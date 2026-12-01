import * as FileSystem from 'expo-file-system/legacy';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { WA_OPS_POLL_MS } from '@duncit/utils';

import * as docs from '@/graphql/waBroadcasts';
import * as ops from '@/graphql/waOps';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { BroadcastScreen } from '../user-leads/broadcasts/BroadcastScreen';
import { BroadcastsTab } from '../user-leads/broadcasts/BroadcastsTab';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
let mockParams: Record<string, unknown> = { id: 'b1' };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** Bulk sends: the list, and one of them with its controls and the people it covers. */

const request = gqlRequest as jest.Mock;
const broadcast = (o: Record<string, unknown> = {}) => ({
  id: 'b1',
  account_phone: '919800000002' as string | null,
  name: 'Sunday football',
  status: 'RUNNING',
  pause_reason: null,
  kind: 'IMAGE',
  text: 'Join us {{name|there}}',
  media_url: 'https://cdn.duncit.com/p.jpg',
  file_name: 'p.jpg',
  total: 10,
  sent: 4,
  failed: 1,
  skipped: 2,
  pending: 3,
  replied: 2,
  created_by_name: 'Asha',
  created_at: '2026-11-29T10:00:00.000Z',
  started_at: '2026-11-29T11:00:00.000Z',
  finished_at: null,
  next_send_at: '2026-11-30T10:00:00.000Z',
  days_left: 1,
  ...o,
});
let current: ReturnType<typeof broadcast> | null;
let health: string;
const RECIPIENTS = [
  {
    id: 'r1',
    lead_id: 'u1',
    phone: '919811000001',
    name: 'Ravi',
    status: 'SENT',
    reason: null,
    sent_at: '2026-11-29T11:00:00.000Z',
    replied_at: '2026-11-29T12:00:00.000Z',
  },
  {
    id: 'r2',
    lead_id: 'u2',
    phone: '919811000002',
    name: '',
    status: 'SKIPPED',
    reason: 'COOLDOWN',
    sent_at: null,
    replied_at: null,
  },
];
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const SLOW = { timeout: 3000 };

beforeEach(() => {
  jest.clearAllMocks();
  current = broadcast();
  mockParams = { id: 'b1' };
  health = 'OK';
  answers = new Map<unknown, Handler>([
    [
      docs.CrmAppWaBroadcastsDocument,
      () => ({ waBroadcasts: { total: current ? 1 : 0, items: current ? [current] : [] } }),
    ],
    [docs.CrmAppWaBroadcastDocument, () => ({ waBroadcast: current })],
    [
      docs.CrmAppWaRecipientsDocument,
      () => ({ waBroadcastRecipients: { total: 2, items: RECIPIENTS } }),
    ],
    [
      docs.CrmAppWaSetBroadcastStatusDocument,
      ({ action }) => {
        current = broadcast({ status: action === 'PAUSE' ? 'PAUSED' : 'RUNNING' });
        return { waSetBroadcastStatus: current };
      },
    ],
    [
      ops.CrmAppWaOpsStatusDocument,
      () => ({
        waSafety: { health, reasons: [] },
        waLogSummary: { open_errors: 0, open_warnings: 0 },
      }),
    ],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

afterEach(() => jest.useRealTimers());

describe('BroadcastsTab', () => {
  it('lists every bulk send with how far it is, searches, and opens one', async () => {
    renderWithTheme(<BroadcastsTab top={<></>} />);
    expect(await screen.findByText('Sunday football', {}, SLOW)).toBeOnTheScreen();
    expect(screen.getByText('4 of 10')).toBeOnTheScreen();
    expect(screen.getByLabelText('Progress of Sunday football').props.accessibilityValue).toEqual(
      expect.objectContaining({ now: 40 }),
    );
    expect(
      screen.getByText('Failed: 1 · Left out: 2 · Replied: 2 · Days left: 1'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/Image · Asha/)).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('wa-broadcast-b1'));
    expect(mockNav.navigate).toHaveBeenCalledWith('WaBroadcast', { id: 'b1' });
    fireEvent.changeText(screen.getByTestId('wa-broadcasts-search'), ' football ');
    await waitFor(
      () =>
        expect(callsTo(docs.CrmAppWaBroadcastsDocument).at(-1)?.[1]).toEqual({
          input: {
            search: 'football',
            filters: [],
            page: 1,
            page_size: 25,
            sort_by: 'created_at',
            sort_dir: 'desc',
          },
        }),
      SLOW,
    );
  });

  it('is sorted and filtered by the portal’s columns, and downloaded', async () => {
    const lastInput = () => callsTo(docs.CrmAppWaBroadcastsDocument).at(-1)?.[1].input;
    renderWithTheme(<BroadcastsTab top={<></>} />);
    await screen.findByText('Sunday football', {}, SLOW);
    await press('wa-broadcasts-sort');
    expect(screen.queryByTestId('wa-broadcasts-sort-sheet-replied')).toBeNull();
    await press('wa-broadcasts-sort-sheet-status');
    await waitFor(
      () => expect(lastInput()).toMatchObject({ sort_by: 'status', sort_dir: 'asc' }),
      SLOW,
    );
    await press('wa-broadcasts-filters');
    // Worked out per row, so there is nothing to filter by.
    expect(screen.queryByTestId('wa-broadcasts-filter-failed-value')).toBeNull();
    await press('wa-broadcasts-filter-status-PAUSED');
    await press('wa-broadcasts-filter-status-DRAFT');
    await press('wa-broadcasts-filter-kind-IMAGE');
    fireEvent.changeText(screen.getByTestId('wa-broadcasts-filter-sent-value'), '4');
    await press('wa-broadcasts-filter-apply');
    await waitFor(
      () =>
        expect(lastInput()).toMatchObject({
          filters: [
            { field: 'status', op: 'in', values: ['PAUSED', 'DRAFT'] },
            { field: 'kind', op: 'in', values: ['IMAGE'] },
            { field: 'sent', op: 'eq', value: '4' },
          ],
        }),
      SLOW,
    );
    expect(screen.getByTestId('wa-broadcasts-active-status')).toHaveTextContent(
      /^Status: Paused, Draft/,
    );
    await press('wa-broadcasts-tools-open');
    await press('wa-broadcasts-tools-download-loaded-csv');
    const [uri, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0] as string[];
    expect(uri).toBe('file:///cache/crm-wa-broadcasts-loaded.csv');
    expect(text).toMatch(/Sunday football,Sending,Image,4,1,2,2,1,.*,Asha,/);
  });

  it('is read again when pulled down, and names the next message only when there is one', async () => {
    renderWithTheme(<BroadcastsTab top={<></>} />);
    expect(await screen.findByText(/^Next message: /, {}, SLOW)).toBeOnTheScreen();
    current = broadcast({ name: 'Monday run', status: 'DRAFT', next_send_at: null });
    await act(async () => fireEvent(screen.getByTestId('wa-broadcasts'), 'refresh'));
    expect(await screen.findByText('Monday run')).toBeOnTheScreen();
    expect(screen.queryByText('Sunday football')).toBeNull();
    expect(screen.queryByText(/Next message/)).toBeNull();
    expect(callsTo(docs.CrmAppWaBroadcastsDocument)).toHaveLength(2);
  });

  it('reads the list again while one is going out, and stops when none is', async () => {
    jest.useFakeTimers();
    renderWithTheme(<BroadcastsTab top={<></>} />);
    await act(() => jest.advanceTimersByTimeAsync(400));
    expect(callsTo(docs.CrmAppWaBroadcastsDocument)).toHaveLength(1);
    current = broadcast({ status: 'DONE' });
    await act(() => jest.advanceTimersByTimeAsync(WA_OPS_POLL_MS + 10));
    expect(callsTo(docs.CrmAppWaBroadcastsDocument)).toHaveLength(2);
    await act(() => jest.advanceTimersByTimeAsync(WA_OPS_POLL_MS * 3));
    expect(callsTo(docs.CrmAppWaBroadcastsDocument)).toHaveLength(2);
  });

  it('says how to start one when there is none, and retries a failed read', async () => {
    current = null;
    const { unmount } = renderWithTheme(<BroadcastsTab top={<></>} />);
    expect(await screen.findByText('No bulk sends yet.', {}, SLOW)).toBeOnTheScreen();
    expect(screen.getByText(/To start a new bulk send/)).toBeOnTheScreen();
    unmount();
    answers.set(docs.CrmAppWaBroadcastsDocument, () => {
      throw new Error('offline');
    });
    renderWithTheme(<BroadcastsTab top={<></>} />);
    expect(await screen.findByText('offline', {}, SLOW)).toBeOnTheScreen();
  });
});

describe('BroadcastScreen', () => {
  it('shows the message, the counters and the people with why they were left out', async () => {
    renderWithTheme(<BroadcastScreen />);
    expect(await screen.findByRole('heading', { name: 'Sunday football' })).toBeOnTheScreen();
    expect(screen.getByTestId('stat-replied')).toHaveProp('aria-label', 'Replied: 2');
    expect(screen.getByText('Join us {{name|there}}')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-image')).toBeOnTheScreen();
    expect(screen.getByText('Send from')).toBeOnTheScreen();
    expect(screen.getByText('+919800000002')).toBeOnTheScreen();
    expect(await screen.findByText('Ravi', {}, SLOW)).toBeOnTheScreen();
    expect(screen.getByText('Written to recently')).toBeOnTheScreen();
    expect(screen.getByText('+919811000002')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('wa-recipient-r2'));
    expect(mockNav.navigate).toHaveBeenCalledWith('UserLeadDetail', { id: 'u2' });
    fireEvent.press(screen.getByTestId('wa-recipients-status-SKIPPED'));
    fireEvent.changeText(screen.getByTestId('wa-recipients-search'), '98');
    await waitFor(
      () =>
        expect(callsTo(docs.CrmAppWaRecipientsDocument).at(-1)?.[1]).toEqual({
          id: 'b1',
          input: {
            search: '98',
            filters: [{ field: 'status', op: 'in', values: ['SKIPPED'] }],
            page: 1,
            page_size: 25,
            sort_by: 'sent_at',
            sort_dir: 'desc',
          },
        }),
      SLOW,
    );
  });

  it('shows people of several statuses at once, sorted and filtered, and downloads them', async () => {
    const lastInput = () => callsTo(docs.CrmAppWaRecipientsDocument).at(-1)?.[1].input;
    renderWithTheme(<BroadcastScreen />);
    await screen.findByText('Ravi', {}, SLOW);
    fireEvent.press(screen.getByTestId('wa-recipients-status-SENT'));
    fireEvent.press(screen.getByTestId('wa-recipients-status-SKIPPED'));
    await press('wa-recipients-sort');
    expect(screen.queryByTestId('wa-recipients-sort-sheet-reason')).toBeNull();
    await press('wa-recipients-sort-sheet-replied_at');
    await press('wa-recipients-filters');
    expect(screen.queryByTestId('wa-recipients-filter-reason-value')).toBeNull();
    // The sheet knows what the chips chose.
    expect(screen.getByTestId('wa-recipients-filter-status-SKIPPED')).toBeChecked();
    expect(screen.getByTestId('wa-recipients-filter-status-FAILED')).not.toBeChecked();
    fireEvent.changeText(screen.getByTestId('wa-recipients-filter-phone-value'), '9811');
    await press('wa-recipients-filter-apply');
    await waitFor(
      () =>
        expect(lastInput()).toMatchObject({
          sort_by: 'replied_at',
          sort_dir: 'desc',
          filters: [
            { field: 'phone', op: 'contains', value: '9811' },
            { field: 'status', op: 'in', values: ['SENT', 'SKIPPED'] },
          ],
        }),
      SLOW,
    );
    await press('wa-recipients-tools-open');
    await press('wa-recipients-tools-download-all-csv');
    expect(lastInput()).toMatchObject({ page: 1, page_size: 100, sort_by: 'replied_at' });
    const [uri, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0] as string[];
    expect(uri).toBe('file:///cache/crm-wa-recipients-all.csv');
    expect(text).toMatch(/—,'\+919811000002,Left out,Written to recently,—,—/);
  });

  it('says what was just done when it was made a moment ago, until the first action', async () => {
    current = broadcast({ status: 'DRAFT' });
    mockParams = { id: 'b1', created: 'drafted' };
    const { unmount } = renderWithTheme(<BroadcastScreen />);
    expect(await screen.findByTestId('wa-broadcast-status')).toHaveTextContent(
      /Saved as a draft\. Nothing is sent yet\./,
    );
    await press('wa-broadcast-START');
    expect(screen.queryByTestId('wa-broadcast-status')).toBeNull();
    unmount();
    current = broadcast();
    mockParams = { id: 'b1', created: 'started' };
    renderWithTheme(<BroadcastScreen />);
    expect(await screen.findByTestId('wa-broadcast-status')).toHaveTextContent(
      /The bulk send has started\./,
    );
  });

  it('names a file without a name by its kind, and an unknown sender as that', async () => {
    const bare = { file_name: null, text: '', created_by_name: null, account_phone: null };
    current = broadcast({ ...bare, kind: 'DOCUMENT', media_url: 'https://cdn.duncit.com/f' });
    const { unmount } = renderWithTheme(<BroadcastScreen />);
    expect(await screen.findByTestId('wa-document')).toHaveTextContent(/Document$/);
    expect(screen.getByText('Message (Document)')).toBeOnTheScreen();
    expect(screen.getByText('Unknown')).toBeOnTheScreen();
    expect(screen.queryByText('Send from')).toBeNull();
    expect(screen.queryByText(/Join us/)).toBeNull();
    unmount();
    current = broadcast({ ...bare, kind: 'IMAGE' });
    renderWithTheme(<BroadcastScreen />);
    expect(await screen.findByTestId('wa-image')).toHaveProp(
      'accessibilityLabel',
      'File of this bulk send: Image',
    );
  });

  it('pauses after a yes, shows why it is paused, and resumes', async () => {
    renderWithTheme(<BroadcastScreen />);
    await screen.findByTestId('wa-broadcast-PAUSE');
    expect(screen.queryByTestId('wa-broadcast-START')).toBeNull();
    await press('wa-broadcast-PAUSE');
    expect(
      screen.getByText('No more messages of “Sunday football” go out until you resume it.'),
    ).toBeOnTheScreen();
    await press('wa-broadcast-dialog-confirm');
    expect(callsTo(docs.CrmAppWaSetBroadcastStatusDocument)[0]?.[1]).toEqual({
      id: 'b1',
      action: 'PAUSE',
    });
    expect(await screen.findByTestId('wa-broadcast-status')).toHaveTextContent(
      /The bulk send is paused/,
    );
    expect(screen.getByTestId('wa-broadcast-chip')).toHaveTextContent('Paused');
    await press('wa-broadcast-RESUME');
    expect(screen.queryByTestId('wa-broadcast-status')).toBeNull();
    await press('wa-broadcast-dialog-confirm');
    expect(await screen.findByText('The bulk send continues.')).toBeOnTheScreen();
  });

  it('starts a draft only with the person’s own word', async () => {
    current = broadcast({ status: 'DRAFT', media_url: null, kind: 'TEXT', next_send_at: null });
    renderWithTheme(<BroadcastScreen />);
    await screen.findByTestId('wa-broadcast-START');
    await press('wa-broadcast-START');
    await press('wa-broadcast-dialog-confirm');
    expect(await screen.findByText('Tick the box first.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWaSetBroadcastStatusDocument)).toHaveLength(0);
    await press('wa-broadcast-agree');
    expect(screen.queryByText('Tick the box first.')).toBeNull();
    await press('wa-broadcast-dialog-confirm');
    expect(callsTo(docs.CrmAppWaSetBroadcastStatusDocument)[0]?.[1]).toMatchObject({
      action: 'START',
    });
    expect(await screen.findByText('The bulk send has started.')).toBeOnTheScreen();
  });

  it('will not start or resume while sending is stopped, and keeps a refused cancel open', async () => {
    health = 'STOP';
    current = broadcast({ status: 'PAUSED', pause_reason: 'RESTRICTED' });
    answers.set(docs.CrmAppWaSetBroadcastStatusDocument, () => {
      throw new Error('Already finished');
    });
    renderWithTheme(<BroadcastScreen />);
    expect(await screen.findByTestId('wa-pause-reason')).toHaveTextContent(
      /Paused: WhatsApp restricted this number/,
    );
    expect(await screen.findByText(/Sending is stopped right now/)).toBeOnTheScreen();
    expect(screen.getByTestId('wa-broadcast-RESUME')).toBeDisabled();
    await press('wa-broadcast-CANCEL');
    await press('wa-broadcast-dialog-confirm');
    expect(await screen.findByTestId('wa-broadcast-dialog-error')).toHaveTextContent(
      'Already finished',
    );
    await press('wa-broadcast-dialog-cancel');
    expect(screen.queryByTestId('wa-broadcast-dialog')).toBeNull();
  });

  it('follows a running one, and reads the people again only when one was settled', async () => {
    jest.useFakeTimers();
    renderWithTheme(<BroadcastScreen />);
    // The bulk send first, then its people once typing would have settled.
    await act(() => jest.advanceTimersByTimeAsync(10));
    await act(() => jest.advanceTimersByTimeAsync(500));
    expect(callsTo(docs.CrmAppWaRecipientsDocument)).toHaveLength(1);
    await act(() => jest.advanceTimersByTimeAsync(WA_OPS_POLL_MS + 10));
    expect(callsTo(docs.CrmAppWaBroadcastDocument)).toHaveLength(2);
    expect(callsTo(docs.CrmAppWaRecipientsDocument)).toHaveLength(1);
    current = broadcast({ sent: 5, pending: 2, status: 'DONE' });
    await act(() => jest.advanceTimersByTimeAsync(WA_OPS_POLL_MS + 10));
    expect(callsTo(docs.CrmAppWaRecipientsDocument)).toHaveLength(2);
    await act(() => jest.advanceTimersByTimeAsync(WA_OPS_POLL_MS * 2));
    expect(callsTo(docs.CrmAppWaBroadcastDocument)).toHaveLength(3);
    expect(screen.queryByTestId('wa-broadcast-PAUSE')).toBeNull();
  });

  it('says so when it is gone, and retries a failed read', async () => {
    current = null;
    const { unmount } = renderWithTheme(<BroadcastScreen />);
    expect(await screen.findByText('This bulk send is no longer here.')).toBeOnTheScreen();
    unmount();
    answers.set(docs.CrmAppWaBroadcastDocument, () => {
      throw new Error('offline');
    });
    renderWithTheme(<BroadcastScreen />);
    expect(await screen.findByText('offline')).toBeOnTheScreen();
  });
});
