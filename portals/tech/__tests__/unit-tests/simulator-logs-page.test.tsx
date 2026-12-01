import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { holds, logEvent, refusal } from '../mocks/simulator-admin.mock';

const spies = vi.hoisted(() => ({ client: { query: vi.fn() }, download: vi.fn() }));
vi.mock('@apollo/client/react', async (io) => ({ ...(await (await import('../mocks/ops')).apolloOpsFactory(io)), useApolloClient: () => spies.client }));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));
vi.mock('@duncit/utils', async (io) => ({ ...(await io<typeof import('@duncit/utils')>()), downloadTextFile: spies.download }));

import LogsPage from '../../src/pages/app-web-simulator/logs';
import { buildLogColumns } from '../../src/pages/app-web-simulator/logs/columns';
import { hasData, prettyJson } from '../../src/pages/app-web-simulator/logs/labels';
import { LOGS_CSV, LOGS_TABLE } from '../../src/pages/app-web-simulator/logs/queries';

const VERIFY = 'TechSimulatorAdminVerifyLogs';
const TIMELINE = 'TechSimulatorAdminTimeline';
const rowOf = (id = 'ev-1') => screen.findByTestId(`tech-simulator-logs-row-${id}`);
const tabNames = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

/** What the table asked the server for, newest first. */
const asked = () => spies.client.query.mock.calls.map(([request]) => request).filter((request) => request.query === LOGS_TABLE).pop().variables;

beforeEach(() => {
  resetOps();
  spies.download.mockReset();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  spies.client.query.mockReset();
  spies.client.query.mockImplementation(async () => ({ data: { simulatorLogsTable: { rows: ops.tableRows, total: ops.tableRows.length }, simulatorLogsCsv: 'at,category\n' } }));
  ops.tableRows = [logEvent()];
  holds('simulator.logs.view');
});

describe('the tabs', () => {
  it('leaves the security logs out for somebody who may not read them', async () => {
    renderWithProviders(<LogsPage />, { initialEntries: ['/?selectedtab=SECURITY'] });
    await rowOf();
    expect(tabNames()).toEqual(['Sessions', 'Interaction', 'Automation', 'Console', 'Network', 'Recording', 'Video', 'Publishing']);
    expect(asked()).toMatchObject({ category: 'SESSION' });
    expect(screen.queryByText('Security log check')).not.toBeInTheDocument();
  });

  it('offers all twelve with the permission, and each asks for its own log', async () => {
    holds('simulator.logs.view', 'simulator.logs.security');
    renderWithProviders(<LogsPage />);
    await rowOf();
    expect(tabNames()).toHaveLength(12);
    fireEvent.click(screen.getByRole('tab', { name: 'Credential use' }));
    await waitFor(() => expect(asked()).toMatchObject({ category: 'CREDENTIAL_USAGE', query: { sort_by: 'at', sort_dir: 'desc', filters: [] } }));
  });
});

describe('one session only', () => {
  it('pins the session from the address, until it is cleared', async () => {
    renderWithProviders(<LogsPage />, { initialEntries: ['/?session=ses-9'] });
    await rowOf();
    expect(asked().query.filters).toEqual([expect.objectContaining({ field: 'session_id', op: 'eq', value: 'ses-9' })]);
    const chip = screen.getByRole('button', { name: 'Session ses-9' });
    fireEvent.keyUp(chip, { key: 'Delete' });
    await waitFor(() => expect(screen.queryByText('Session ses-9')).not.toBeInTheDocument());
    await waitFor(() => expect(asked().query.filters).toEqual([]));
  });
});

describe('one line', () => {
  it('opens with every field, its data and the session around it', async () => {
    ops.q[TIMELINE] = {
      data: {
        simulatorSessionTimeline: [
          { id: 'ev-1', at: '2026-11-21T09:00:00.000Z', category: 'SESSION', type: 'SESSION_STARTED', result: 'OK', message: 'Opened', duration_ms: 1 },
          { id: 'ev-2', at: '2026-11-21T09:01:00.000Z', category: 'CONSOLE', type: 'ERROR', result: 'FAILED', message: '', duration_ms: 1 },
        ],
      },
    };
    ops.tableRows = [logEvent({ chain_seq: 41 })];
    renderWithProviders(<LogsPage />);
    fireEvent.click(within(await rowOf()).getByText('SESSION_STARTED'));
    const drawer = within(await screen.findByRole('dialog', { name: 'SESSION_STARTED' }));
    expect(drawer.getByText('41')).toBeInTheDocument();
    expect(drawer.getByText('corr-1')).toBeInTheDocument();
    expect(drawer.getByText(/"attempt": 1/)).toBeInTheDocument();
    const items = within(drawer.getByRole('list', { name: 'Session timeline' })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveAttribute('aria-current', 'true');
    expect(items[1]).not.toHaveAttribute('aria-current');
    expect(within(items[1]).getByText('Console · ERROR')).toBeInTheDocument();
    fireEvent.click(drawer.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('has no data and no timeline when there is none', async () => {
    ops.tableRows = [logEvent({ session_id: '', data_json: '{}', environment: '' })];
    renderWithProviders(<LogsPage />);
    fireEvent.click(within(await rowOf()).getByText('SESSION_STARTED'));
    const drawer = within(await screen.findByRole('dialog'));
    expect(drawer.getByText('Not chained')).toBeInTheDocument();
    expect(drawer.queryByText('Data')).not.toBeInTheDocument();
    expect(drawer.queryByText('Session timeline')).not.toBeInTheDocument();
  });

  it.each([
    [{ data: { simulatorSessionTimeline: [] } }, 'Nothing else was logged in this session.'],
    [{ error: new Error('Timeline is down') }, 'Timeline is down'],
  ])('says so when the session has nothing to show', async (state, text) => {
    ops.q[TIMELINE] = state;
    renderWithProviders(<LogsPage />);
    fireEvent.click(within(await rowOf()).getByText('SESSION_STARTED'));
    expect(within(await screen.findByRole('dialog')).getByText(text)).toBeInTheDocument();
  });

  it('waits for the session', async () => {
    ops.q[TIMELINE] = { loading: true };
    renderWithProviders(<LogsPage />);
    fireEvent.click(within(await rowOf()).getByText('SESSION_STARTED'));
    expect(within(await screen.findByRole('dialog')).queryByRole('list', { name: 'Session timeline' })).not.toBeInTheDocument();
  });
});

describe('exporting', () => {
  it('saves the open log as a file', async () => {
    renderWithProviders(<LogsPage />);
    await rowOf();
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(spies.download).toHaveBeenCalledWith('at,category\n', 'simulator-session.csv', 'text/csv'));
    expect(spies.client.query).toHaveBeenCalledWith({ query: LOGS_CSV, variables: { category: 'SESSION' }, fetchPolicy: 'no-cache' });
  });

  it('saves nothing when the server refuses or answers nothing', async () => {
    renderWithProviders(<LogsPage />);
    await rowOf();
    const button = screen.getByRole('button', { name: 'Export CSV' });
    spies.client.query.mockRejectedValueOnce(refusal('You may not read security logs.', 'FORBIDDEN'));
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('You may not read security logs.'));
    await waitFor(() => expect(button).toBeEnabled());
    const before = spies.client.query.mock.calls.length;
    spies.client.query.mockResolvedValueOnce({ data: undefined } as never);
    fireEvent.click(button);
    await waitFor(() => expect(spies.client.query.mock.calls.length).toBeGreaterThan(before));
    await waitFor(() => expect(button).toBeEnabled());
    expect(spies.download).not.toHaveBeenCalled();
  });
});

describe('verifying the chain', () => {
  beforeEach(() => holds('simulator.logs.view', 'simulator.logs.security'));

  it.each([
    [{ ok: true, checked: 12, first_seq: 1, last_seq: 12, broken_at: 0 }, 'Every line adds up: 12 checked, from 1 to 12.'],
    [{ ok: true, checked: 0, first_seq: 0, last_seq: 0, broken_at: 0 }, 'There are no security lines to check yet.'],
    [{ ok: false, checked: 7, first_seq: 1, last_seq: 12, broken_at: 8 }, 'Line 8 does not add up. 7 lines were checked.'],
  ])('says what the server found', async (report, text) => {
    ops.mut[VERIFY] = vi.fn().mockResolvedValue({ data: { verifySimulatorLogs: report } });
    renderWithProviders(<LogsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Verify log' }));
    const alert = await screen.findByText(text);
    expect(alert.closest('.MuiAlert-root')?.className).toMatch(report.ok ? /success/i : /error/i);
  });

  it('claims nothing when it could not be checked', async () => {
    ops.mut[VERIFY] = vi.fn().mockRejectedValue(refusal('Try again later'));
    renderWithProviders(<LogsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Verify log' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Try again later'));
    expect(screen.queryByText(/add up/)).not.toBeInTheDocument();
    expect(mutation(VERIFY)).toHaveBeenCalledTimes(1);
  });
});

describe('the values behind the columns', () => {
  it('reads as text, and an empty value as a dash', () => {
    const value = (field: string, row = logEvent()) => buildLogColumns((key) => key).find((column) => column.field === field)?.valueGetter?.(row);
    expect(value('actor_kind')).toBe('Asha Rao · simulator.actor.human');
    expect(value('result')).toBe('simulator.result.ok');
    expect(['error_code', 'operation', 'message', 'device_name', 'application_key'].map((field) => value(field, logEvent({ error_code: '', operation: '', message: '', device_name: '', application_key: '' })))).toEqual(['—', '—', '—', '—', '—']);
  });

  it('shows data that is not JSON as it came', () => {
    expect(prettyJson('not json')).toBe('not json');
    expect(['', '{}', '{"a":1}'].map(hasData)).toEqual([false, false, true]);
  });
});
