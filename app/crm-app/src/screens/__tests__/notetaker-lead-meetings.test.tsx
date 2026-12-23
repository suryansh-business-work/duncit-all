import { act, fireEvent, screen } from '@testing-library/react-native';

import type { Lead } from '@/features/leads/useLead';
import * as docs from '@/graphql/notetaker';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { MeetingsTab } from '../lead/tabs/MeetingsTab';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: {} }),
}));

/** Lead › Meetings: the note taker meetings about this lead, and Send note taker for it. */

const request = gqlRequest as jest.Mock;
const LEAD = { id: 'v1', name: 'Brew Cafe' } as unknown as Lead;
const row = (n: number) => ({
  id: `m${n}`,
  title: `Meeting ${n}`,
  status: 'COMPLETED',
  bot_name: 'Duncit CRM Note Taker',
  scheduled_at: null,
  created_at: '2026-12-23T10:00:00.000Z',
  duration_seconds: 600,
  owner_name: 'Priya',
  notes_status: 'READY',
  failure_reason: '',
  link: null,
});
const page = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => row(from + i));
const renderTab = () =>
  renderWithTheme(<MeetingsTab kind="VENUE_LEAD" id="v1" lead={LEAD} onChanged={jest.fn()} />);
const meetingCalls = () =>
  request.mock.calls.filter(([doc]) => doc === docs.CrmAppNotetakerMeetingsDocument);

beforeEach(() => jest.clearAllMocks());

describe('MeetingsTab', () => {
  it('lists only this lead’s CRM meetings, newest first, and opens one', async () => {
    request.mockResolvedValue({ notetakerMeetingsTable: { total: 2, rows: page(1, 2) } });
    renderTab();
    expect(screen.getByText('Meetings the note taker recorded about Brew Cafe.')).toBeOnTheScreen();
    fireEvent.press(await screen.findByTestId('meeting-row-m2'));
    expect(mockNav.navigate).toHaveBeenCalledWith('NotetakerMeeting', { id: 'm2' });
    expect(meetingCalls()[0]?.[1]).toEqual(
      expect.objectContaining({
        source: 'CRM',
        link_entity_id: 'v1',
        query: expect.objectContaining({ page: 1, sort_by: 'created_at', sort_dir: 'desc' }),
      }),
    );
    expect(screen.queryByTestId('lead-meetings-more')).toBeNull();
  });

  it('sends the note taker with this lead filled in', () => {
    request.mockResolvedValue({ notetakerMeetingsTable: { total: 0, rows: [] } });
    renderTab();
    fireEvent.press(screen.getByTestId('lead-meetings-send'));
    expect(mockNav.navigate).toHaveBeenCalledWith('NotetakerSchedule', {
      lead: { kind: 'VENUE_LEAD', id: 'v1', label: 'Brew Cafe' },
    });
  });

  it('says when no meeting is linked yet', async () => {
    request.mockResolvedValue({ notetakerMeetingsTable: { total: 0, rows: [] } });
    renderTab();
    expect(await screen.findByText('No note taker meetings yet.')).toBeOnTheScreen();
  });

  it('loads the next page on request', async () => {
    request
      .mockResolvedValueOnce({ notetakerMeetingsTable: { total: 30, rows: page(1, 25) } })
      .mockResolvedValueOnce({ notetakerMeetingsTable: { total: 30, rows: page(26, 5) } });
    renderTab();
    const more = await screen.findByTestId('lead-meetings-more');
    await act(async () => fireEvent.press(more));
    expect(await screen.findByTestId('meeting-row-m30')).toBeOnTheScreen();
    expect(meetingCalls()[1]?.[1].query.page).toBe(2);
    expect(screen.queryByTestId('lead-meetings-more')).toBeNull();
  });

  it('says why the meetings could not be read, and reads them again on retry', async () => {
    request.mockRejectedValueOnce(new Error('Network down'));
    renderTab();
    expect(await screen.findByText('Network down')).toBeOnTheScreen();
    request.mockResolvedValue({ notetakerMeetingsTable: { total: 1, rows: page(1, 1) } });
    await act(async () => fireEvent.press(screen.getByTestId('state-retry')));
    expect(await screen.findByTestId('meeting-row-m1')).toBeOnTheScreen();
  });
});
