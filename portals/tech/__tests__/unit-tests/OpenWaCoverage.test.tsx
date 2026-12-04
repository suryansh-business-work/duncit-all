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
  it('counts operations, tests, gaps and the assessed version, and breaks them down', () => {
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
    expect(screen.getByText('Nothing to show')).toBeInTheDocument();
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
    fireEvent.change(screen.getByLabelText('Search the rows below'), { target: { value: 'browser' } });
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
