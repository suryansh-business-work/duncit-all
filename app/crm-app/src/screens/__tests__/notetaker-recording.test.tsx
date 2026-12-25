import { Linking } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { languageOptions } from '@/forms/notetaker-schedule/notetaker-schedule.types';
import * as docs from '@/graphql/notetaker';
import { fallbackT } from '@/i18n/fallback';
import { activityLabel } from '@/screens/notetaker/meeting/ActivityTab';
import { RecordingBar } from '@/screens/notetaker/meeting/RecordingBar';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** A meeting's recording on the phone: a signed link per press, opened in the phone's browser. */

const request = gqlRequest as jest.Mock;
const openURL = jest.spyOn(Linking, 'openURL');
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));

beforeEach(() => {
  request.mockReset();
  openURL.mockReset().mockResolvedValue(true);
  request.mockResolvedValue({
    openNotetakerRecording: { url: 'https://server.duncit.com/upload/notetaker-recording/m1?t' },
  });
});

it.each([
  ['meeting-recording-play', false],
  ['meeting-recording-download', true],
])('asks for a link and opens it (%s)', async (button, download) => {
  renderWithTheme(<RecordingBar meetingId="m1" />);
  await press(button);
  expect(request).toHaveBeenCalledWith(docs.CrmAppNotetakerRecordingDocument, {
    id: 'm1',
    download,
  });
  expect(openURL).toHaveBeenCalledWith('https://server.duncit.com/upload/notetaker-recording/m1?t');
  expect(screen.queryByTestId('meeting-recording-error')).toBeNull();
});

it('says why when the recording is no longer there', async () => {
  request.mockRejectedValueOnce(new Error('There is no recording to play.'));
  renderWithTheme(<RecordingBar meetingId="m1" />);
  await press('meeting-recording-play');
  expect(screen.getByTestId('meeting-recording-error')).toHaveTextContent(
    /There is no recording to play\./,
  );
  expect(openURL).not.toHaveBeenCalled();
});

it('offers every language with words, the mixed one as auto detect', () => {
  const options = languageOptions(fallbackT);
  expect(options).toHaveLength(102);
  expect(options.find((option) => option.value === 'mixed')?.label).toBe('Auto detect (mixed)');
  expect(options.filter((option) => option.label.startsWith('notetaker.'))).toEqual([]);
});

it.each([
  ['SHARED', 'Same call as another meeting'],
  ['ALERTED', 'Owner emailed'],
  ['CALENDAR_UPDATED', 'Updated from the calendar'],
  ['CALENDAR_CANCELLED', 'Cancelled from the calendar'],
  ['RECORDING_PLAYED', 'Recording played'],
  ['RECORDING_DOWNLOADED', 'Recording downloaded'],
])('words the %s activity', (action, words) => {
  expect(activityLabel(action, fallbackT)).toBe(words);
});
