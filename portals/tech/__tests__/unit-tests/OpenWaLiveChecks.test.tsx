/**
 * Tech › OpenWA › Coverage › Live checks. What has to hold: the safe reads run against the live gateway
 * only after a yes, each result is shown and counted, and the matrix reloads to show the new last tests.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { coverage } from '../mocks/openwa.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io as never));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/openwa-table')).OpenWaTableProbe }));

import CoveragePage from '../../src/pages/openwa/capability-coverage';

const refetch = vi.fn();
const seed = () => {
  ops.q.OpenWaCoverage = { data: { openwaCoverage: coverage() }, refetch };
};
const rowsOf = (name: string) => within(screen.getByRole('table', { name })).queryAllByRole('row');
const value = (row: HTMLElement, col: string) => row.querySelector(`[data-col="${col}"]`)?.getAttribute('data-value');

beforeEach(() => {
  resetOps();
  vi.clearAllMocks();
  refetch.mockResolvedValue({});
});

describe('live checks', () => {
  const press = () => fireEvent.click(screen.getByRole('button', { name: 'Run live checks' }));

  it('does nothing unless the person says yes', async () => {
    seed();
    ops.confirm.mockResolvedValue(false);
    renderWithProviders(<CoveragePage />);
    press();
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Run the live checks?', confirmLabel: 'Run live checks' })));
    expect(mutation('RunOpenWaLiveChecks')).not.toHaveBeenCalled();
  });

  it('shows each result, says how many were verified, and reloads the matrix', async () => {
    seed();
    ops.confirm.mockResolvedValue(true);
    mutation('RunOpenWaLiveChecks').mockResolvedValue({
      data: {
        runOpenwaLiveChecks: [
          { op: 'ChatController_getChats', tool: 'openwa_chats_list', verification: 'VERIFIED', http_status: 200, message: 'ok' },
          { op: 'SessionController_me', tool: null, verification: 'UNSUPPORTED', http_status: null, message: 'Engine cannot' },
        ],
      },
    });
    renderWithProviders(<CoveragePage />);
    press();
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('1 of 2 reads verified'));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    await waitFor(() => expect(rowsOf('Live checks')).toHaveLength(2));
    const [first, second] = rowsOf('Live checks');
    expect(value(first, 'verification')).toBe('Verified');
    expect(first.querySelector('[data-col="verification"]')).toHaveTextContent('Verified');
    expect(value(first, 'http_status')).toBe('200');
    expect(value(second, 'tool')).toBe('');
    expect(value(second, 'http_status')).toBe('');
    expect(value(second, 'message')).toBe('Engine cannot');
    fireEvent.change(within(screen.getByRole('table', { name: 'Live checks' })).getByLabelText('Search the rows below'), { target: { value: 'engine' } });
    await waitFor(() => expect(rowsOf('Live checks')).toHaveLength(1));
    expect(rowsOf('Live checks')[0]).toHaveAttribute('data-id', 'SessionController_me');
  });

  it('says when no read could run, and stays quiet when the server answered nothing', async () => {
    seed();
    ops.confirm.mockResolvedValue(true);
    mutation('RunOpenWaLiveChecks').mockResolvedValueOnce({ data: { runOpenwaLiveChecks: [] } });
    renderWithProviders(<CoveragePage />);
    press();
    expect(await screen.findByText('No check ran')).toBeInTheDocument();
    mutation('RunOpenWaLiveChecks').mockResolvedValueOnce({ data: undefined });
    press();
    await waitFor(() => expect(mutation('RunOpenWaLiveChecks')).toHaveBeenCalledTimes(2));
    expect(ops.notifySuccess).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('shows the server’s refusal, and a reload that fails', async () => {
    seed();
    ops.confirm.mockResolvedValue(true);
    mutation('RunOpenWaLiveChecks').mockRejectedValueOnce(new Error('The gateway is not set up.'));
    renderWithProviders(<CoveragePage />);
    press();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The gateway is not set up.'));
    expect(refetch).not.toHaveBeenCalled();
    mutation('RunOpenWaLiveChecks').mockResolvedValueOnce({ data: { runOpenwaLiveChecks: [] } });
    refetch.mockRejectedValueOnce(new Error('The registry is busy.'));
    press();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The registry is busy.'));
  });
});
