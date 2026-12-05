/**
 * Tech › OpenWA › Coverage. What has to hold: the totals and the matrix say what Duncit covers and what it
 * does not, a filter reaches the server as picked, only a runnable capability offers Run, and the live
 * checks run only after a yes and then reload the matrix.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { capability, coverage } from '../mocks/openwa.mock';

const h = vi.hoisted(() => ({ vars: vi.fn() }));
vi.mock('@apollo/client/react', async (io) => {
  const made = await (await import('../mocks/ops')).apolloOpsFactory(io as never);
  return { ...made, useQuery: (doc: never, options?: { variables?: unknown }) => (h.vars(options?.variables), made.useQuery(doc)) };
});
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/openwa-table')).OpenWaTableProbe }));

import CoveragePage from '../../src/pages/openwa/capability-coverage';
import { isRunnable } from '../../src/pages/openwa/capability-coverage/CoverageTable';

const refetch = vi.fn();
const seed = (data = coverage()) => {
  ops.q.OpenWaCoverage = { data: { openwaCoverage: data }, refetch };
};
const lastFilter = () => h.vars.mock.calls.map(([vars]) => vars).filter((vars) => vars && 'filter' in vars).at(-1)?.filter;
const rowsOf = (name: string) => within(screen.getByRole('table', { name })).queryAllByRole('row');
const value = (row: HTMLElement, col: string) => row.querySelector(`[data-col="${col}"]`)?.getAttribute('data-value');

async function pick(label: string, option: string) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: option }));
}

beforeEach(() => {
  resetOps();
  vi.clearAllMocks();
  refetch.mockResolvedValue({});
});

describe('loading the report', () => {
  it('waits, then says why it could not load', () => {
    ops.q.OpenWaCoverage = { loading: true };
    const { unmount } = renderWithProviders(<CoveragePage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    ops.q.OpenWaCoverage = { error: new Error('Only Tech can manage the WhatsApp gateway.') };
    renderWithProviders(<CoveragePage />);
    expect(screen.getByText(/Only Tech can manage the WhatsApp gateway/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Run a capability' })).toHaveAttribute('href', '/openwa/run');
  });

  it('keeps the last report on screen while a new filter loads, and hides a refetch error behind it', () => {
    ops.q.OpenWaCoverage = Object.assign({ loading: true, error: new Error('flaky') }, { previousData: { openwaCoverage: coverage() } });
    renderWithProviders(<CoveragePage />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText('flaky')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Capabilities (3 of 207)' })).toBeInTheDocument();
  });
});

describe('the totals', () => {
  it('counts operations, tests, gaps and the assessed version, and breaks them down', async () => {
    seed();
    renderWithProviders(<CoveragePage />);
    expect(lastFilter()).toEqual({ status: undefined, access: undefined, area: undefined, search: undefined, gaps_only: undefined });
    expect(screen.getByText('207')).toBeInTheDocument();
    expect(screen.getByText('3 listed')).toBeInTheDocument();
    expect(screen.getByText('35 verified')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Engine WWEBJS')).toBeInTheDocument();
    expect(screen.getByText('Implemented')).toBeInTheDocument();
    expect(screen.getByText('groups')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('Nothing to show')).toHaveLength(1));
  });

  it('says when the engine was not reported', () => {
    seed(coverage({ engine: null }));
    renderWithProviders(<CoveragePage />);
    expect(screen.getByText('Engine not reported')).toBeInTheDocument();
  });
});

describe('the matrix', () => {
  it('shows each capability, its last test, its gap, and Run only where Duncit can run it', async () => {
    seed();
    renderWithProviders(<CoveragePage />);
    await waitFor(() => expect(rowsOf('Capabilities')).toHaveLength(4));
    const rows = Object.fromEntries(rowsOf('Capabilities').map((row) => [row.getAttribute('data-id'), row]));
    const chats = rows.ChatController_getChats;
    expect(value(chats, 'path')).toBe('GET /sessions/{id}/chats');
    expect(value(chats, 'status')).toBe('Implemented');
    expect(value(chats, 'access')).toBe('Read');
    expect(value(chats, 'reason')).toBe('Lists chats.');
    expect(value(chats, 'enabled')).toBe('Yes');
    expect(value(chats, 'engine_supported')).toBe('Yes');
    expect(value(chats, 'test.checked_at')).toMatch(/^Verified, /);
    expect(within(chats).getByRole('link', { name: 'Run ChatController_getChats' })).toHaveAttribute('href', '/openwa/run?op=ChatController_getChats');
    const kill = rows.SessionController_forceKill;
    expect(value(kill, 'tool')).toBe('');
    expect(value(kill, 'status')).toBe('Excluded');
    expect(value(kill, 'access')).toBe('Destructive');
    expect(value(kill, 'reason')).toBe('Kills the browser');
    expect(value(kill, 'enabled')).toBe('No');
    expect(value(kill, 'engine_supported')).toBe('Unknown');
    expect(value(kill, 'test.checked_at')).toBe('Never tested');
    expect(value(kill, 'gap')).toBe('Never tested');
    expect(within(kill).queryByRole('link')).not.toBeInTheDocument();
    expect(value(rows.GroupController_leave, 'gap')).toBe('');
  });

  it('finds a capability by its tool or note', async () => {
    seed();
    renderWithProviders(<CoveragePage />);
    await waitFor(() => expect(rowsOf('Capabilities')).toHaveLength(4));
    fireEvent.change(within(screen.getByRole('table', { name: 'Capabilities' })).getByLabelText('Search the rows below'), { target: { value: 'browser' } });
    await waitFor(() => expect(rowsOf('Capabilities')).toHaveLength(1));
    expect(rowsOf('Capabilities')[0]).toHaveAttribute('data-id', 'SessionController_forceKill');
  });

  it('runs only what is implemented, switched on and has an input shape', () => {
    expect(isRunnable(capability())).toBe(true);
    expect(isRunnable(capability({ status: 'EXISTING' }))).toBe(false);
    expect(isRunnable(capability({ enabled: false }))).toBe(false);
    expect(isRunnable(capability({ input_schema_json: null }))).toBe(false);
  });
});

describe('filtering', () => {
  it('sends the picked status, access, area, search and gaps, and Clear sends none', async () => {
    seed();
    renderWithProviders(<CoveragePage />);
    await pick('Status', 'Excluded');
    await pick('Access', 'Destructive');
    await pick('Area', 'groups');
    fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), { target: { value: ' kill ' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Only gaps' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(lastFilter()).toEqual({ status: 'EXCLUDED', access: 'DESTRUCTIVE', area: 'groups', search: 'kill', gaps_only: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(lastFilter()).toEqual({ status: undefined, access: undefined, area: undefined, search: undefined, gaps_only: undefined }));
    expect(screen.getByRole('switch', { name: 'Only gaps' })).not.toBeChecked();
  });

  it('refuses a search that is too long', async () => {
    seed();
    renderWithProviders(<CoveragePage />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), { target: { value: 'x'.repeat(201) } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Use at most 200 characters')).toBeInTheDocument();
    expect(lastFilter().search).toBeUndefined();
  });
});

describe('coverage stage by stage', () => {
  it('shows eligible, mapped, runnable and verified against what is eligible, on the connected engines', () => {
    seed();
    renderWithProviders(<CoveragePage />);
    expect(screen.getByText('151')).toBeInTheDocument();
    expect(screen.getByText('56 excluded')).toBeInTheDocument();
    expect(screen.getByText('99.3%')).toBeInTheDocument();
    expect(screen.getByText('99.3% of eligible, 1 missing')).toBeInTheDocument();
    expect(screen.getByText('92.7% of eligible, on whatsapp-web.js, baileys')).toBeInTheDocument();
    expect(screen.getByText('23.2% of eligible, 2 failed, 105 waiting')).toBeInTheDocument();
  });

  it('says so when no account is connected on any engine', () => {
    seed(coverage({ engines: [] }));
    renderWithProviders(<CoveragePage />);
    expect(screen.getByText('92.7% of eligible, on no connected account')).toBeInTheDocument();
  });

  it('breaks coverage down by engine and by area', async () => {
    seed();
    renderWithProviders(<CoveragePage />);
    await waitFor(() => expect(rowsOf('Coverage by engine')).toHaveLength(2));
    const [wwjs, baileys] = rowsOf('Coverage by engine');
    expect(value(wwjs, 'engine')).toBe('whatsapp-web.js');
    expect(value(wwjs, 'connected')).toBe('Yes');
    expect(value(wwjs, 'can_run')).toBe('137');
    expect(value(wwjs, 'only_here')).toBe('14');
    expect(value(wwjs, 'coverage_pct')).toBe('91.3%');
    expect(value(baileys, 'connected')).toBe('No');
    await waitFor(() => expect(rowsOf('Coverage by area')).toHaveLength(1));
    const [chats] = rowsOf('Coverage by area');
    expect(value(chats, 'area')).toBe('chats');
    expect(value(chats, 'eligible')).toBe('20');
    expect(value(chats, 'mapped')).toBe('20');
    expect(value(chats, 'executable')).toBe('19');
    expect(value(chats, 'verified')).toBe('5');
    expect(value(chats, 'coverage_pct')).toBe('100%');
  });

  it('shows per capability whether it can run now, is verified, and its last real run', async () => {
    seed(
      coverage({
        rows: [
          capability(),
          capability({ op: 'A_ok', executable: false, verified: false, last_ok_at: '2026-12-01T08:00:00.000Z' }),
          capability({ op: 'B_failed', last_ok_at: '2026-12-01T08:00:00.000Z', last_failed_at: '2026-12-02T08:00:00.000Z', last_failure: 'Gateway timeout' }),
          capability({ op: 'C_unknown', last_failed_at: '2026-12-02T08:00:00.000Z', last_failure: null }),
          capability({ op: 'D_recovered', last_ok_at: '2026-12-03T08:00:00.000Z', last_failed_at: '2026-12-02T08:00:00.000Z', last_failure: 'old' }),
        ],
      })
    );
    renderWithProviders(<CoveragePage />);
    await waitFor(() => expect(rowsOf('Capabilities')).toHaveLength(5));
    const rows = Object.fromEntries(rowsOf('Capabilities').map((row) => [row.getAttribute('data-id'), row]));
    expect(value(rows.ChatController_getChats, 'executable')).toBe('Yes');
    expect(value(rows.ChatController_getChats, 'verified')).toBe('Yes');
    expect(value(rows.ChatController_getChats, 'last_ok_at')).toBe('Not run in 90 days');
    expect(value(rows.A_ok, 'executable')).toBe('No');
    expect(value(rows.A_ok, 'verified')).toBe('No');
    expect(value(rows.A_ok, 'last_ok_at')).toMatch(/^OK /);
    expect(value(rows.B_failed, 'last_ok_at')).toMatch(/^Failed .+: Gateway timeout$/);
    expect(value(rows.C_unknown, 'last_ok_at')).toMatch(/^Failed .+: Unknown$/);
    expect(value(rows.D_recovered, 'last_ok_at')).toMatch(/^OK /);
  });
});
