import { Linking } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import * as docs from '@/graphql/notetaker';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { NotetakerScreen } from '../notetaker/NotetakerScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
let mockParams: Record<string, unknown> | undefined;
let mockFocus: (() => void) | null = null;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: (fn: () => void) => {
    mockFocus = fn;
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]);
  },
}));

/** CRM › Note Taker: the meetings on four tabs, Join now / Schedule, and the calendar card. */

const request = gqlRequest as jest.Mock;
const AVAILABLE = {
  enabled: true,
  reason: '',
  bot_name: 'Duncit CRM Note Taker',
  calendar_connected: false,
  calendar_email: '',
  calendar_auto_join: false,
  sees_all: false,
};
const ROW = {
  id: 'm1',
  title: 'Brew Cafe intro',
  status: 'WAITING_ADMISSION',
  bot_name: 'Duncit CRM Note Taker',
  scheduled_at: '2026-12-24T10:00:00.000Z',
  created_at: '2026-12-23T10:00:00.000Z',
  duration_seconds: 2700,
  owner_name: 'Priya',
  notes_status: 'NONE',
  failure_reason: '',
  link: { kind: 'CRM_LEAD', entity_type: 'VENUE_LEAD', entity_id: 'v1', label: 'Brew Cafe' },
};
const FAILED = {
  ...ROW,
  id: 'm2',
  title: 'Host call',
  status: 'FAILED',
  scheduled_at: null,
  duration_seconds: null,
  owner_name: '',
  failure_reason: 'Nobody admitted the note taker.',
  link: null,
};
type Handler = (vars: Record<string, unknown>) => unknown;
let availability: typeof AVAILABLE;
let rows: object[];
let total: number;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppNotetakerAvailabilityDocument)
      return { notetakerAvailability: availability };
    if (doc === docs.CrmAppNotetakerMeetingsDocument)
      return { notetakerMeetingsTable: { total, rows } };
    if (doc === docs.CrmAppNotetakerConnectCalendarDocument)
      return { connectNotetakerCalendar: 'https://accounts.google.com/o/oauth2/auth?x=1' };
    if (doc === docs.CrmAppNotetakerAutoJoinDocument)
      return { setNotetakerCalendarAutoJoin: { calendar_auto_join: true } };
    if (doc === docs.CrmAppNotetakerSyncCalendarDocument) return { syncNotetakerCalendar: 3 };
    if (doc === docs.CrmAppNotetakerDisconnectCalendarDocument)
      return { disconnectNotetakerCalendar: true };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = undefined;
  mockFocus = null;
  availability = { ...AVAILABLE };
  rows = [ROW, FAILED];
  total = 2;
  serve();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

describe('NotetakerScreen', () => {
  it('lists the Upcoming meetings of the CRM console with status, time, length, owner and lead', async () => {
    renderWithTheme(<NotetakerScreen />);
    expect(await screen.findByText('Brew Cafe intro')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppNotetakerMeetingsDocument)[0]?.[1]).toEqual({
      source: 'CRM',
      bucket: 'UPCOMING',
      link_entity_id: null,
      query: { page: 1, page_size: 25, sort_by: 'created_at', sort_dir: 'desc' },
    });
    expect(callsTo(docs.CrmAppNotetakerAvailabilityDocument)[0]?.[1]).toEqual({ source: 'CRM' });
    expect(screen.getByTestId('meeting-status-m1')).toHaveTextContent('Waiting for admission');
    expect(screen.getByTestId('meeting-status-m2')).toHaveTextContent('Failed');
    const first = within(screen.getByTestId('meeting-row-m1'));
    expect(first.getByText(/45m · Priya$/)).toBeOnTheScreen();
    expect(first.getByText('About: Brew Cafe')).toBeOnTheScreen();
    expect(screen.getByText('Nobody admitted the note taker.')).toBeOnTheScreen();
    expect(screen.getByText('You see your own meetings.')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('meeting-row-m1'));
    expect(mockNav.navigate).toHaveBeenCalledWith('NotetakerMeeting', { id: 'm1' });
  });

  it('opens Join now and Schedule, which are off with the reason when the console is off', async () => {
    renderWithTheme(<NotetakerScreen />);
    await screen.findByText('Brew Cafe intro');
    fireEvent.press(screen.getByTestId('notetaker-join-now'));
    expect(mockNav.navigate).toHaveBeenCalledWith('NotetakerSchedule', { joinNow: true });
    fireEvent.press(screen.getByTestId('notetaker-schedule'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('NotetakerSchedule');
  });

  it('says why the note taker is off and keeps Join now and Schedule from being pressed', async () => {
    availability = {
      ...AVAILABLE,
      enabled: false,
      reason: 'The Tech team switched the note taker off.',
    };
    renderWithTheme(<NotetakerScreen />);
    expect(await screen.findByTestId('notetaker-unavailable')).toHaveTextContent(
      'The Tech team switched the note taker off.',
    );
    expect(screen.getByTestId('notetaker-schedule')).toBeDisabled();
    expect(screen.getByTestId('notetaker-join-now')).toBeDisabled();
    expect(screen.queryByTestId('notetaker-calendar')).toBeNull();
  });

  it('falls back to the console-off sentence when the server gives no reason, and shows a failed availability', async () => {
    availability = { ...AVAILABLE, enabled: false };
    renderWithTheme(<NotetakerScreen />);
    expect(await screen.findByTestId('notetaker-unavailable')).toHaveTextContent(
      'The note taker is off for this console.',
    );
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppNotetakerAvailabilityDocument, () => Promise.reject(new Error('Signed out'))],
      ]),
    );
    renderWithTheme(<NotetakerScreen />);
    expect(await screen.findByTestId('notetaker-availability-error')).toHaveTextContent(
      'Signed out',
    );
  });

  it('switches tabs, opening on the one the link names, and says when a tab is empty', async () => {
    mockParams = { tab: 'COMPLETED' };
    rows = [];
    total = 0;
    renderWithTheme(<NotetakerScreen />);
    expect(await screen.findByText('No meetings here yet.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppNotetakerMeetingsDocument)[0]?.[1].bucket).toBe('COMPLETED');
    fireEvent.press(screen.getByTestId('notetaker-tab-FAILED'));
    await waitFor(() =>
      expect(callsTo(docs.CrmAppNotetakerMeetingsDocument).at(-1)?.[1].bucket).toBe('FAILED'),
    );
  });

  it('reads the Live tab every five seconds without a skeleton, and the list again when back on screen', async () => {
    renderWithTheme(<NotetakerScreen />);
    await screen.findByText('Brew Cafe intro');
    jest.useFakeTimers();
    try {
      fireEvent.press(screen.getByTestId('notetaker-tab-LIVE'));
      await act(async () => {
        jest.advanceTimersByTime(400);
      });
      const live = () =>
        callsTo(docs.CrmAppNotetakerMeetingsDocument).filter(([, v]) => v.bucket === 'LIVE');
      expect(live()).toHaveLength(1);
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(live()).toHaveLength(2);
      expect(screen.getByText('Brew Cafe intro')).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
    const before = callsTo(docs.CrmAppNotetakerAvailabilityDocument).length;
    await act(async () => mockFocus?.());
    await waitFor(() =>
      expect(callsTo(docs.CrmAppNotetakerAvailabilityDocument).length).toBe(before + 1),
    );
  });

  it('reads the next page at the end of the list, and again when pulled down', async () => {
    total = 30;
    renderWithTheme(<NotetakerScreen />);
    await screen.findByText('Brew Cafe intro');
    await act(async () => screen.getByTestId('notetaker-meetings').props.onEndReached());
    expect(callsTo(docs.CrmAppNotetakerMeetingsDocument).at(-1)?.[1].query.page).toBe(2);
    const before = callsTo(docs.CrmAppNotetakerMeetingsDocument).length;
    await act(async () => screen.getByTestId('notetaker-meetings').props.onRefresh());
    expect(callsTo(docs.CrmAppNotetakerMeetingsDocument)).toHaveLength(before + 1);
  });

  it('shows a list that could not be read, with a retry that reads it again', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppNotetakerMeetingsDocument, () => Promise.reject(new Error('Server down'))],
      ]),
    );
    renderWithTheme(<NotetakerScreen />);
    expect(await screen.findByText('Server down')).toBeOnTheScreen();
    serve();
    await act(async () => fireEvent.press(screen.getByTestId('state-retry')));
    expect(await screen.findByText('Brew Cafe intro')).toBeOnTheScreen();
  });

  it('keeps the meetings and offers a retry at the foot when a later page fails', async () => {
    total = 30;
    renderWithTheme(<NotetakerScreen />);
    await screen.findByText('Brew Cafe intro');
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppNotetakerMeetingsDocument, () => Promise.reject(new Error('Page failed'))],
      ]),
    );
    await act(async () => screen.getByTestId('notetaker-meetings').props.onEndReached());
    expect(await screen.findByText('Page failed')).toBeOnTheScreen();
    expect(screen.getByText('Brew Cafe intro')).toBeOnTheScreen();
    serve();
    await act(async () => fireEvent.press(screen.getByTestId('state-retry')));
    await waitFor(() => expect(screen.queryByText('Page failed')).toBeNull());
  });
});

describe('CalendarCard', () => {
  it('connects Google Calendar in the browser with the consent link the server made', async () => {
    renderWithTheme(<NotetakerScreen />);
    expect(
      await screen.findByText(
        'Google Calendar is not connected. Connect it to let the note taker join your meetings on its own.',
      ),
    ).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('notetaker-calendar-connect')));
    expect(callsTo(docs.CrmAppNotetakerConnectCalendarDocument)[0]?.[1]).toEqual({
      source: 'CRM',
    });
    expect(Linking.openURL).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/auth?x=1');
  });

  it('says why connecting failed', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppNotetakerConnectCalendarDocument,
          () => Promise.reject(new Error('No OAuth client')),
        ],
      ]),
    );
    renderWithTheme(<NotetakerScreen />);
    const connect = await screen.findByTestId('notetaker-calendar-connect');
    await act(async () => fireEvent.press(connect));
    expect(screen.getByTestId('notetaker-calendar-error')).toHaveTextContent('No OAuth client');
  });

  it('switches auto-join, syncs now (saying how many were added) and disconnects, reading again each time', async () => {
    availability = {
      ...AVAILABLE,
      calendar_connected: true,
      calendar_email: 'priya@duncit.com',
      sees_all: true,
    };
    renderWithTheme(<NotetakerScreen />);
    expect(await screen.findByText('Connected as priya@duncit.com')).toBeOnTheScreen();
    expect(screen.getByText('You see every meeting of this console.')).toBeOnTheScreen();
    const reads = () => callsTo(docs.CrmAppNotetakerAvailabilityDocument).length;
    const before = reads();
    await act(async () => fireEvent.press(screen.getByTestId('notetaker-calendar-auto-join')));
    expect(callsTo(docs.CrmAppNotetakerAutoJoinDocument)[0]?.[1]).toEqual({
      source: 'CRM',
      enabled: true,
    });
    await waitFor(() => expect(reads()).toBe(before + 1));
    await act(async () => fireEvent.press(screen.getByTestId('notetaker-calendar-sync')));
    expect(screen.getByTestId('notetaker-calendar-synced')).toHaveTextContent(
      '3 meetings added from your calendar.',
    );
    await act(async () => fireEvent.press(screen.getByTestId('notetaker-calendar-disconnect')));
    expect(callsTo(docs.CrmAppNotetakerDisconnectCalendarDocument)).toHaveLength(1);
  });

  it('shows a failed sync without losing the card', async () => {
    availability = { ...AVAILABLE, calendar_connected: true, calendar_email: 'priya@duncit.com' };
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppNotetakerSyncCalendarDocument,
          () => Promise.reject(new Error('Calendar revoked')),
        ],
      ]),
    );
    renderWithTheme(<NotetakerScreen />);
    const sync = await screen.findByTestId('notetaker-calendar-sync');
    await act(async () => fireEvent.press(sync));
    expect(screen.getByTestId('notetaker-calendar-error')).toHaveTextContent('Calendar revoked');
    expect(screen.queryByTestId('notetaker-calendar-synced')).toBeNull();
  });
});
