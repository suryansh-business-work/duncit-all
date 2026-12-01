import * as FileSystem from 'expo-file-system/legacy';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as ops from '@/graphql/waOps';
import { CrmAppWhatsappConnectDocument } from '@/graphql/whatsappGenerator';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { WaLogsScreen } from '../wa/logs/WaLogsScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** The gateway log: what went wrong, what to do, the button that does it, and marking it handled. */

const request = gqlRequest as jest.Mock;
const log = (o: Record<string, unknown> = {}) => ({
  id: 'g1',
  level: 'ERROR',
  source: 'session',
  code: 'SESSION_LOST',
  message: 'The session was lost',
  detail: 'HTTP 409 not ready',
  action: 'RECONNECT',
  count: 3,
  first_at: '2026-11-29T10:00:00.000Z',
  last_at: '2026-11-30T10:00:00.000Z',
  ai_advice: null,
  resolved_at: null,
  resolved_by_name: null,
  resolved_note: null,
  account_id: null as string | null,
  ...o,
});
const LOST = log({ account_id: 'acc2' });
const RESTRICTED = log({
  id: 'g2',
  level: 'WARNING',
  source: 'send',
  code: 'ACCOUNT_RESTRICTED',
  message: 'WhatsApp restricted the number',
  detail: '',
  action: 'PAUSE_SENDING',
  count: 1,
});
let rows: ReturnType<typeof log>[];
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const lastInput = () => callsTo(ops.CrmAppWaGatewayLogsDocument).at(-1)?.[1].input;
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const SLOW = { timeout: 3000 };
const open = async (id: string) => {
  await screen.findByTestId(`wa-log-${id}`, {}, SLOW);
  await press(`wa-log-${id}-open`);
};

beforeEach(() => {
  jest.clearAllMocks();
  rows = [LOST, RESTRICTED];
  answers = new Map<unknown, Handler>([
    [
      ops.CrmAppWaGatewayLogsDocument,
      () => ({ waGatewayLogs: { total: rows.length, items: rows } }),
    ],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

describe('WaLogsScreen', () => {
  it('lists the open logs, newest first, and filters by state, level, source and text', async () => {
    renderWithTheme(<WaLogsScreen />);
    expect(await screen.findByText('The session was lost', {}, SLOW)).toBeOnTheScreen();
    expect(screen.getByText('Connection · Open')).toBeOnTheScreen();
    expect(screen.getByText(/Seen 3 times, last on/)).toBeOnTheScreen();
    expect(screen.getByText(/^First seen: .* · Code: SESSION_LOST$/)).toBeOnTheScreen();
    expect(lastInput()).toEqual({
      search: null,
      filters: [{ field: 'is_open', op: 'is_true' }],
      page: 1,
      page_size: 25,
      sort_by: 'last_at',
      sort_dir: 'desc',
    });
    fireEvent.press(screen.getByTestId('wa-logs-view-handled'));
    fireEvent.press(screen.getByTestId('wa-logs-level-ERROR'));
    fireEvent.press(screen.getByTestId('wa-logs-level-WARNING'));
    fireEvent.press(screen.getByTestId('wa-logs-source-send'));
    fireEvent.changeText(screen.getByTestId('wa-logs-search'), ' lost ');
    await waitFor(
      () =>
        expect(lastInput()).toMatchObject({
          search: 'lost',
          filters: [
            { field: 'is_open', op: 'is_false' },
            { field: 'level', op: 'in', values: ['ERROR', 'WARNING'] },
            { field: 'source', op: 'in', values: ['send'] },
          ],
        }),
      SLOW,
    );
    // The chips and the filter sheet are one filter; taking one value off keeps the other.
    fireEvent.press(screen.getByTestId('wa-logs-level-ERROR'));
    expect(screen.getByTestId('wa-logs-active-level')).toHaveTextContent(/^Level: Warning/);
    fireEvent.press(screen.getByTestId('wa-logs-view-all'));
    fireEvent.press(screen.getByTestId('wa-logs-level-ALL'));
    fireEvent.press(screen.getByTestId('wa-logs-source-ALL'));
    await waitFor(() => expect(lastInput()).toMatchObject({ filters: [] }), SLOW);
    expect(screen.queryByTestId('wa-logs-active')).toBeNull();
  });

  it('is sorted and filtered by the columns the portal offers', async () => {
    renderWithTheme(<WaLogsScreen />);
    await screen.findByTestId('wa-log-g1', {}, SLOW);
    await press('wa-logs-sort');
    // What happened is text of its own: the server does not order by it.
    expect(screen.queryByTestId('wa-logs-sort-sheet-message')).toBeNull();
    await press('wa-logs-sort-sheet-count');
    await waitFor(
      () => expect(lastInput()).toMatchObject({ sort_by: 'count', sort_dir: 'desc' }),
      SLOW,
    );
    await press('wa-logs-filters');
    expect(screen.queryByTestId('wa-logs-filter-is_open-true')).toBeNull();
    fireEvent.changeText(screen.getByTestId('wa-logs-filter-message-value'), ' session ');
    await press('wa-logs-filter-count-op-gte');
    fireEvent.changeText(screen.getByTestId('wa-logs-filter-count-value'), '3');
    await press('wa-logs-filter-apply');
    await waitFor(
      () =>
        expect(lastInput()).toMatchObject({
          filters: [
            { field: 'is_open', op: 'is_true' },
            { field: 'message', op: 'contains', value: 'session' },
            { field: 'count', op: 'gte', value: '3' },
          ],
        }),
      SLOW,
    );
    expect(screen.getByTestId('wa-logs-active-count')).toHaveTextContent(/^Times ≥ 3/);
    expect(screen.getByTestId('wa-logs-filters')).toHaveProp('aria-label', 'Filters (2)');
  });

  it('ticks every open log it has read, to mark them in one go', async () => {
    rows = [LOST, RESTRICTED, log({ id: 'g4', resolved_at: '2026-11-30T11:00:00.000Z' })];
    answers.set(ops.CrmAppWaResolveLogsDocument, () => ({ waResolveGatewayLogs: 2 }));
    renderWithTheme(<WaLogsScreen />);
    await screen.findByTestId('wa-log-g1', {}, SLOW);
    expect(screen.getByText('Select all 2 loaded')).toBeOnTheScreen();
    await press('wa-logs-select-all');
    expect(screen.getByTestId('wa-log-g2-tick')).toBeChecked();
    expect(screen.getByTestId('wa-log-g4-tick')).not.toBeChecked();
    await press('wa-logs-bar-resolve');
    await press('wa-resolve-submit');
    expect(callsTo(ops.CrmAppWaResolveLogsDocument)[0]?.[1]).toEqual({
      ids: ['g1', 'g2'],
      note: null,
    });
  });

  it('has nothing to select when every log is handled', async () => {
    rows = [log({ resolved_at: '2026-11-30T11:00:00.000Z' })];
    renderWithTheme(<WaLogsScreen />);
    await screen.findByTestId('wa-log-g1', {}, SLOW);
    expect(screen.queryByTestId('wa-logs-select-all')).toBeNull();
  });

  it('downloads the logs of the view as the portal’s file', async () => {
    renderWithTheme(<WaLogsScreen />);
    await screen.findByTestId('wa-log-g1', {}, SLOW);
    await press('wa-logs-tools-open');
    // Not a server table: no change log, link or bulk delete.
    expect(screen.queryByTestId('wa-logs-tools-changes')).toBeNull();
    await press('wa-logs-tools-download-loaded-csv');
    const [uri, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0] as string[];
    expect(uri).toBe('file:///cache/crm-wa-gateway-logs-loaded.csv');
    const [header, first] = (text ?? '').split('\r\n');
    expect(header).toContain('Level,Where,What happened,Code,Times,First seen,Last seen,Status');
    expect(first).toMatch(/^ERROR,Connection,The session was lost,SESSION_LOST,3,.*,Open$/);
  });

  it('says so when there is nothing, and retries a failed read', async () => {
    rows = [];
    const { unmount } = renderWithTheme(<WaLogsScreen />);
    expect(await screen.findByText('No logs here. That is good news.', {}, SLOW)).toBeOnTheScreen();
    unmount();
    answers.set(ops.CrmAppWaGatewayLogsDocument, () => {
      throw new Error('offline');
    });
    renderWithTheme(<WaLogsScreen />);
    expect(await screen.findByText('offline', {}, SLOW)).toBeOnTheScreen();
  });

  it('opens a log, restarts the connection, and explains it with AI', async () => {
    answers.set(CrmAppWhatsappConnectDocument, () => ({ waConnect: { id: 'acc2' } }));
    answers.set(ops.CrmAppWaExplainLogDocument, () => ({
      waExplainGatewayLog: { ...LOST, ai_advice: 'Scan the QR again.' },
    }));
    renderWithTheme(<WaLogsScreen />);
    await open('g1');
    expect(screen.getByText('HTTP 409 not ready')).toBeOnTheScreen();
    expect(screen.getByText('Connection · SESSION_LOST')).toBeOnTheScreen();
    expect(screen.getByText('Restart the connection')).toBeOnTheScreen();
    await press('wa-log-action');
    expect(callsTo(CrmAppWhatsappConnectDocument)[0]?.[1]).toEqual({
      restart: true,
      account_id: 'acc2',
    });
    expect(await screen.findByTestId('wa-log-status')).toHaveTextContent(
      /The connection is restarting/,
    );
    await press('wa-log-explain');
    expect(callsTo(ops.CrmAppWaExplainLogDocument)[0]?.[1]).toEqual({ id: 'g1' });
    expect(await screen.findByText('Scan the QR again.')).toBeOnTheScreen();
    expect(screen.getByText('Explain again')).toBeOnTheScreen();
    await press('wa-log-sheet-close');
    expect(screen.queryByTestId('wa-log-sheet')).toBeNull();
  });

  it('restarts the first account for a log about none of them', async () => {
    rows = [log()];
    answers.set(CrmAppWhatsappConnectDocument, () => ({ waConnect: { id: 'default' } }));
    renderWithTheme(<WaLogsScreen />);
    await open('g1');
    await press('wa-log-action');
    expect(callsTo(CrmAppWhatsappConnectDocument)[0]?.[1]).toEqual({
      restart: true,
      account_id: null,
    });
  });

  it('pauses every bulk send from a restriction, and shows why an action failed', async () => {
    answers.set(ops.CrmAppWaPauseAllDocument, () => ({ waPauseAllBroadcasts: 2 }));
    answers.set(ops.CrmAppWaExplainLogDocument, () => {
      throw new Error('AI is off');
    });
    renderWithTheme(<WaLogsScreen />);
    await open('g2');
    expect(screen.getByText('The gateway gave no more details.')).toBeOnTheScreen();
    await press('wa-log-action');
    expect(await screen.findByTestId('wa-log-status')).toHaveTextContent(/2 bulk sends paused/);
    await press('wa-log-explain');
    expect(await screen.findByTestId('wa-log-error')).toHaveTextContent(/AI is off/);
  });

  it('offers no button for advice only, and shows who handled a log or that it closed by itself', async () => {
    rows = [
      log({
        action: 'WAIT',
        resolved_at: '2026-11-30T11:00:00.000Z',
        resolved_by_name: 'Asha',
        resolved_note: 'Waited',
      }),
      log({ id: 'g3', resolved_at: '2026-11-30T11:00:00.000Z', resolved_note: 'AUTO' }),
    ];
    renderWithTheme(<WaLogsScreen />);
    await open('g1');
    expect(screen.getByText('Wait a while, it clears by itself')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-log-action')).toBeNull();
    expect(screen.queryByTestId('wa-log-resolve')).toBeNull();
    expect(screen.getByTestId('wa-log-handled')).toHaveTextContent(/Handled by Asha on .* Waited/);
    await press('wa-log-sheet-close');
    await press('wa-log-g3-open');
    expect(screen.getByTestId('wa-log-handled')).toHaveTextContent(
      /Closed by itself on .* The problem went away\./,
    );
  });

  it('says so when it is not known who handled a log', async () => {
    rows = [log({ resolved_at: '2026-11-30T11:00:00.000Z', resolved_note: 'Relinked' })];
    renderWithTheme(<WaLogsScreen />);
    await open('g1');
    expect(screen.getByTestId('wa-log-handled')).toHaveTextContent(
      /Handled by Unknown on .* Relinked/,
    );
  });

  it('marks the ticked open logs as handled with a note', async () => {
    rows = [LOST, RESTRICTED, log({ id: 'g4', resolved_at: '2026-11-30T11:00:00.000Z' })];
    answers.set(ops.CrmAppWaResolveLogsDocument, () => ({ waResolveGatewayLogs: 2 }));
    renderWithTheme(<WaLogsScreen />);
    await screen.findByTestId('wa-log-g1', {}, SLOW);
    expect(screen.queryByTestId('wa-logs-bar')).toBeNull();
    await press('wa-log-g1-tick');
    await press('wa-log-g2-tick');
    await press('wa-log-g4-tick');
    // The handled one is ticked too, but there is nothing to mark on it.
    expect(screen.getByTestId('wa-logs-bar-status')).toHaveTextContent('2 selected');
    await press('wa-logs-bar-resolve');
    expect(screen.getByText('Mark 2 logs as handled')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('wa-resolve-note'), '  Relinked ');
    await press('wa-resolve-submit');
    expect(callsTo(ops.CrmAppWaResolveLogsDocument)[0]?.[1]).toEqual({
      ids: ['g1', 'g2'],
      note: 'Relinked',
    });
    expect(await screen.findByTestId('wa-logs-status')).toHaveTextContent(
      /2 logs marked as handled/,
    );
    expect(screen.queryByTestId('wa-logs-bar')).toBeNull();
  });

  it('keeps the note when marking fails, refuses one that is too long, and can be closed', async () => {
    answers.set(ops.CrmAppWaResolveLogsDocument, () => {
      throw new Error('Try again');
    });
    renderWithTheme(<WaLogsScreen />);
    await open('g1');
    await press('wa-log-resolve');
    fireEvent.changeText(screen.getByTestId('wa-resolve-note'), 'x'.repeat(501));
    await press('wa-resolve-submit');
    expect(await screen.findByTestId('wa-resolve-note-error')).toHaveTextContent(
      'This is too long.',
    );
    expect(callsTo(ops.CrmAppWaResolveLogsDocument)).toHaveLength(0);
    fireEvent.changeText(screen.getByTestId('wa-resolve-note'), '');
    await press('wa-resolve-submit');
    expect(callsTo(ops.CrmAppWaResolveLogsDocument)[0]?.[1]).toEqual({ ids: ['g1'], note: null });
    expect(await screen.findByTestId('wa-resolve-error')).toHaveTextContent('Try again');
    await press('wa-resolve-cancel');
    expect(screen.queryByTestId('wa-resolve')).toBeNull();
  });
});
