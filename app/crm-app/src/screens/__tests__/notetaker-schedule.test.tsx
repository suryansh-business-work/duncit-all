import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { scheduleDefaults } from '@/forms/notetaker-schedule';
import { CrmAppScheduleNotetakerDocument } from '@/graphql/notetaker';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { NotetakerScheduleScreen } from '../notetaker/NotetakerScheduleScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  setOptions: jest.fn(),
  dispatch: jest.fn(),
};
let mockParams: Record<string, unknown> | undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
  StackActions: {
    replace: (name: string, params: object) => ({ type: 'REPLACE', name, params }),
  },
}));

/** Send the note taker: the portal's schedule dialog on a phone, with the shared rules. */

const request = gqlRequest as jest.Mock;
const open = DateTimePickerAndroid.open as jest.Mock;
const MEET = 'https://meet.google.com/abc-defg-hij';

const fillRequired = () => {
  fireEvent.changeText(screen.getByTestId('notetaker-title'), '  Brew Cafe intro ');
  fireEvent.changeText(screen.getByTestId('notetaker-url'), MEET);
  fireEvent.press(screen.getByTestId('notetaker-consent'));
};
const submit = () => act(async () => fireEvent.press(screen.getByTestId('notetaker-submit')));
/** The phone's picker answers the date step, then the time step, with this moment. */
const pickDate = (date: Date) =>
  open.mockImplementation(({ onChange }) => onChange({ type: 'set' }, date));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = undefined;
  request.mockResolvedValue({ scheduleNotetakerMeeting: { id: 'm9', status: 'QUEUED' } });
});

describe('NotetakerScheduleScreen', () => {
  it('opens Join now on "now" and Schedule on "at a time"', () => {
    expect(scheduleDefaults(true).when).toBe('now');
    expect(scheduleDefaults(false)).toMatchObject({
      when: 'later',
      auto_join: true,
      language: '',
      consent_confirmed: false,
    });
  });

  it('refuses an empty title, a link that is not Google Meet and a missing consent, sending nothing', async () => {
    mockParams = { joinNow: true };
    renderWithTheme(<NotetakerScheduleScreen />);
    fireEvent.changeText(screen.getByTestId('notetaker-url'), 'https://zoom.us/j/123');
    await submit();
    expect(screen.getByText('This is required.')).toBeOnTheScreen();
    expect(
      screen.getByText('Paste a Google Meet link like https://meet.google.com/abc-defg-hij.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Confirm that everyone is told the meeting is recorded.'),
    ).toBeOnTheScreen();
    expect(request).not.toHaveBeenCalled();
  });

  it('sends the bot now for the CRM console, with the default language, then opens the meeting', async () => {
    mockParams = { joinNow: true };
    renderWithTheme(<NotetakerScheduleScreen />);
    expect(screen.queryByTestId('notetaker-at')).toBeNull();
    fillRequired();
    await submit();
    expect(request).toHaveBeenCalledWith(CrmAppScheduleNotetakerDocument, {
      input: {
        source: 'CRM',
        title: 'Brew Cafe intro',
        meeting_url: MEET,
        scheduled_at: null,
        auto_join: true,
        language: null,
        link_kind: null,
        link_entity_type: null,
        link_entity_id: null,
        consent_confirmed: true,
      },
    });
    expect(mockNav.dispatch).toHaveBeenCalledWith({
      type: 'REPLACE',
      name: 'NotetakerMeeting',
      params: { id: 'm9' },
    });
  });

  it('schedules a lead’s meeting at a picked time, auto-join off and in Hindi, linked to the lead', async () => {
    mockParams = { lead: { kind: 'HOST_LEAD', id: 'h1', label: 'Asha Yoga' } };
    renderWithTheme(<NotetakerScheduleScreen />);
    expect(screen.getByTestId('notetaker-schedule-about')).toHaveTextContent('About: Asha Yoga');
    fillRequired();
    // The empty picker reads the same words; after a send they show again as its error.
    expect(screen.getAllByText('Pick a date and time.')).toHaveLength(1);
    await submit();
    expect(screen.getAllByText('Pick a date and time.')).toHaveLength(2);
    expect(request).not.toHaveBeenCalled();
    const at = new Date(Date.now() + 86_400_000);
    pickDate(at);
    await act(async () => fireEvent.press(screen.getByTestId('notetaker-at')));
    fireEvent.press(screen.getByTestId('notetaker-auto-join'));
    fireEvent.press(screen.getByTestId('notetaker-language-hi'));
    await submit();
    expect(request.mock.calls[0]?.[1].input).toMatchObject({
      scheduled_at: at.toISOString(),
      auto_join: false,
      language: 'hi',
      link_kind: 'CRM_LEAD',
      link_entity_type: 'HOST_LEAD',
      link_entity_id: 'h1',
    });
  });

  it('refuses a time in the past', async () => {
    renderWithTheme(<NotetakerScheduleScreen />);
    fillRequired();
    pickDate(new Date(Date.now() - 3_600_000));
    await act(async () => fireEvent.press(screen.getByTestId('notetaker-at')));
    await submit();
    expect(screen.getByText('Pick a time in the future.')).toBeOnTheScreen();
    expect(request).not.toHaveBeenCalled();
  });

  it('switches between now and a time, and says why the server refused', async () => {
    renderWithTheme(<NotetakerScheduleScreen />);
    fireEvent.press(screen.getByTestId('notetaker-when-now'));
    expect(screen.queryByTestId('notetaker-at')).toBeNull();
    fireEvent.press(screen.getByTestId('notetaker-when-later'));
    expect(screen.getByTestId('notetaker-at')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('notetaker-when-now'));
    fillRequired();
    request.mockRejectedValueOnce(new Error('The queue is full.'));
    await submit();
    expect(screen.getByTestId('notetaker-schedule-error')).toHaveTextContent('The queue is full.');
    expect(mockNav.dispatch).not.toHaveBeenCalled();
  });
});
