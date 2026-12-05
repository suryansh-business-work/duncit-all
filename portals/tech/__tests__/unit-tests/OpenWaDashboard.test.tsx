/**
 * Tech › OpenWA › Dashboard. What has to hold: a gateway that is down, drifted or silent says so in words,
 * every account shows its webhook, and registering webhooks asks first and reports what it could not do.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { diagnostics } from '../mocks/openwa.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io as never));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/openwa-table')).OpenWaTableProbe }));

import DashboardPage from '../../src/pages/openwa/dashboard';

const refetch = vi.fn();
const seed = (data = diagnostics()) => {
  ops.q.OpenWaDiagnostics = { data: { openwaDiagnostics: data }, refetch };
};
const cell = (row: HTMLElement, col: string) => row.querySelector(`[data-col="${col}"]`) as HTMLElement;

beforeEach(() => {
  resetOps();
  vi.clearAllMocks();
  refetch.mockResolvedValue({});
});

describe('the gateway at a glance', () => {
  it('waits, then says why it could not load', () => {
    ops.q.OpenWaDiagnostics = { loading: true };
    const { unmount } = renderWithProviders(<DashboardPage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Register webhooks' })).toBeDisabled();
    unmount();
    ops.q.OpenWaDiagnostics = { error: new Error('Only Tech can manage the WhatsApp gateway.') };
    renderWithProviders(<DashboardPage />);
    expect(screen.getByText(/Only Tech can manage the WhatsApp gateway/)).toBeInTheDocument();
  });

  it('shows the version against the assessed one, the engine, accounts, events and each check', () => {
    seed();
    renderWithProviders(<DashboardPage />);
    expect(screen.getByText('1.4.0')).toBeInTheDocument();
    expect(screen.getByText('Assessed on 1.4.0')).toBeInTheDocument();
    expect(screen.getByText('WWEBJS')).toBeInTheDocument();
    expect(screen.getByText('The gateway answers')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 connected')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    const checks = screen.getByRole('list', { name: 'Checks' });
    expect(within(checks).getByText('Gateway')).toBeInTheDocument();
    expect(within(checks).getByText('Drift.')).toBeInTheDocument();
    expect(within(checks).getByText('Warning')).toBeInTheDocument();
    expect(within(checks).getByText('mystery')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Coverage' })).toHaveAttribute('href', '/openwa/coverage');
  });

  it('says plainly when the gateway is unreachable, drifted, silent or unsure of its failures', () => {
    seed(diagnostics({ reachable: false, gateway_version: null, version_drift: true, engine: null, last_event_at: null, delivery_failures: null, events_last_24h: 0 }));
    renderWithProviders(<DashboardPage />);
    expect(screen.getByText('The registry was assessed on 1.4.0: assess the changes')).toBeInTheDocument();
    expect(screen.getByText('The gateway does not answer')).toBeInTheDocument();
    expect(screen.getByText('No event yet')).toBeInTheDocument();
    expect(screen.getAllByText('Unknown')).toHaveLength(3);
  });

  it('lists every account with its webhook, and an account with none says so', async () => {
    seed(diagnostics({ webhooks: [{ account_id: 'acc-1', status: 'FAILED', webhook_id: null, active: null, last_triggered_at: null, message: null }] }));
    renderWithProviders(<DashboardPage />);
    const table = screen.getByRole('table', { name: 'Linked accounts and webhooks' });
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(2));
    const [first, second] = within(table).getAllByRole('row');
    expect(cell(first, 'name')).toHaveTextContent('Sales');
    expect(cell(first, 'webhook.status')).toHaveTextContent('Failed');
    expect(cell(first, 'webhook.active')).toHaveAttribute('data-value', 'Unknown');
    expect(cell(first, 'webhook.last_triggered_at')).toHaveAttribute('data-value', '');
    expect(cell(first, 'webhook.message')).toHaveAttribute('data-value', '');
    expect(cell(first, 'is_primary')).toHaveAttribute('data-value', 'Yes');
    expect(cell(second, 'name')).toHaveTextContent('acc-2');
    expect(cell(second, 'phone')).toHaveAttribute('data-value', '');
    expect(cell(second, 'blocked')).toHaveAttribute('data-value', 'Yes');
    expect(cell(second, 'webhook.status')).toHaveTextContent('None');
    expect(cell(second, 'status')).toHaveTextContent('DISCONNECTED');
  });

  it('shows the last delivery and the note of a registered webhook, and finds an account by its number', async () => {
    seed();
    renderWithProviders(<DashboardPage />);
    const table = screen.getByRole('table', { name: 'Linked accounts and webhooks' });
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(2));
    const first = within(table).getAllByRole('row')[0];
    expect(cell(first, 'webhook.last_triggered_at').getAttribute('data-value')).not.toBe('');
    expect(cell(first, 'webhook.message')).toHaveAttribute('data-value', 'ok');
    fireEvent.change(within(table).getByLabelText('Search accounts'), { target: { value: '919800000001' } });
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(1));
  });
});

describe('registering webhooks', () => {
  const press = () => fireEvent.click(screen.getByRole('button', { name: 'Register webhooks' }));

  it('does nothing unless the person says yes', async () => {
    seed();
    ops.confirm.mockResolvedValue(false);
    renderWithProviders(<DashboardPage />);
    press();
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Register Duncit’s webhook on every account?' })));
    expect(mutation('OpenWaEnsureWebhooks')).not.toHaveBeenCalled();
  });

  it('reports every account set, and reloads the page', async () => {
    seed();
    ops.confirm.mockResolvedValue(true);
    mutation('OpenWaEnsureWebhooks').mockResolvedValue({ data: { openwaEnsureWebhooks: [{ account_id: 'acc-1', status: 'CREATED' }, { account_id: 'acc-2', status: 'UPDATED' }] } });
    renderWithProviders(<DashboardPage />);
    press();
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Webhooks are set on 2 accounts'));
    expect(refetch).toHaveBeenCalled();
  });

  it('says how many could not be set', async () => {
    seed();
    ops.confirm.mockResolvedValue(true);
    mutation('OpenWaEnsureWebhooks').mockResolvedValue({ data: { openwaEnsureWebhooks: [{ account_id: 'acc-1', status: 'REGISTERED' }, { account_id: 'acc-2', status: 'FAILED' }, { account_id: 'acc-3', status: 'NOT_CONFIGURED' }] } });
    renderWithProviders(<DashboardPage />);
    press();
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Webhooks are set on 1 accounts; 2 could not be set. The table says why.'));
  });

  it('shows the server’s refusal, and stays quiet when it answered nothing', async () => {
    seed();
    ops.confirm.mockResolvedValue(true);
    mutation('OpenWaEnsureWebhooks').mockRejectedValueOnce(new Error('Only Tech can manage the WhatsApp gateway.'));
    renderWithProviders(<DashboardPage />);
    press();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Only Tech can manage the WhatsApp gateway.'));
    mutation('OpenWaEnsureWebhooks').mockResolvedValueOnce({ data: undefined });
    press();
    await waitFor(() => expect(mutation('OpenWaEnsureWebhooks')).toHaveBeenCalledTimes(2));
    expect(ops.notifySuccess).not.toHaveBeenCalled();
    expect(refetch).not.toHaveBeenCalled();
  });
});

describe('the Baileys gateway and group creation', () => {
  it('shows the Baileys version when it answers, and names the new checks', () => {
    seed(diagnostics({ checks: [
      { key: 'baileys', state: 'OK', message: 'Baileys gateway answers.' },
      { key: 'groups', state: 'WARN', message: 'No account can create groups.' },
    ] }));
    renderWithProviders(<DashboardPage />);
    expect(screen.getByText('1.5.0')).toBeInTheDocument();
    expect(screen.getByText('Baileys answers.')).toBeInTheDocument();
    const checks = screen.getByRole('list', { name: 'Checks' });
    expect(within(checks).getByText('Baileys gateway')).toBeInTheDocument();
    expect(within(checks).getByText('Group creation')).toBeInTheDocument();
  });

  it('says when Baileys is not set up, not answering, or answers without a version', () => {
    const baileys = (over: object) => [{ engine: 'baileys', configured: true, reachable: true, version: null, message: 'm', ...over }];
    seed(diagnostics({ gateways: [] }));
    const { unmount } = renderWithProviders(<DashboardPage />);
    expect(screen.getByText('Not set up')).toBeInTheDocument();
    unmount();
    seed(diagnostics({ gateways: baileys({ configured: false }) }));
    const second = renderWithProviders(<DashboardPage />);
    expect(screen.getByText('Not set up')).toBeInTheDocument();
    second.unmount();
    seed(diagnostics({ gateways: baileys({ reachable: false, message: 'Connection refused' }) }));
    const third = renderWithProviders(<DashboardPage />);
    expect(screen.getByText('Not answering')).toBeInTheDocument();
    expect(screen.getByText('Connection refused')).toBeInTheDocument();
    third.unmount();
    seed(diagnostics({ gateways: baileys({}) }));
    renderWithProviders(<DashboardPage />);
    expect(screen.getAllByText('Unknown').length).toBeGreaterThan(0);
  });
});
