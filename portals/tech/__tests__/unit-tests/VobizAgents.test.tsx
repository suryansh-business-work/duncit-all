/**
 * Environment › Vobiz › Agents: each agent's CRM web or app endpoint, and
 * whether it is signed in to Vobiz calling as it last reported.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { formatDateTime } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { vobizTable } from '../mocks/vobiz-table';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/vobiz-table')).VobizTable }));

import AgentsPanel from '../../src/pages/environment/vobiz/agents';

const agent = (over: Record<string, unknown> = {}) => ({
  user_id: 'u1',
  name: 'Asha Rao',
  email: 'asha@duncit.test',
  identity: 'u1_MA123',
  platform: 'WEB',
  registered: true,
  error: null,
  last_seen_at: '2026-12-16T10:00:00.000Z',
  ...over,
});
const ON_WEB = agent();
const OFF_ANDROID = agent({ platform: 'ANDROID', registered: false, error: 'Microphone blocked', name: '', last_seen_at: '2026-12-16T09:00:00.000Z' });
const ON_IPHONE = agent({ user_id: 'u2', name: 'Dev Shah', identity: 'u2_MA123', platform: 'IOS' });
const FUTURE = agent({ user_id: 'u3', platform: 'DESKTOP' });

const cell = (id: string, col: string) => screen.getByTestId(`row-${id}`).querySelector(`[data-col="${col}"]`);

beforeEach(() => {
  resetOps();
  vobizTable.search = '';
  ops.q.CrmVoipAgents = { data: { crmVoipAgents: [ON_WEB, OFF_ANDROID, ON_IPHONE, FUTURE] } };
});

describe('the agents list', () => {
  it('shows each agent’s endpoint, where it calls from, whether it is registered, its last problem and when it last reported', async () => {
    renderWithProviders(<AgentsPanel />);
    await screen.findByTestId('row-u1:WEB');
    expect(cell('u1:WEB', 'name')).toHaveAttribute('data-value', 'Asha Rao');
    expect(cell('u1:WEB', 'identity')).toHaveAttribute('data-value', 'u1_MA123');
    expect(cell('u1:WEB', 'platform')).toHaveAttribute('data-value', 'CRM web');
    expect(cell('u1:WEB', 'registered')).toHaveTextContent('Registered');
    expect(cell('u1:WEB', 'error')).toHaveAttribute('data-value', '—');
    expect(cell('u1:WEB', 'last_seen_at')).toHaveAttribute('data-value', formatDateTime(ON_WEB.last_seen_at));

    // An agent without a name on file is shown by email.
    expect(cell('u1:ANDROID', 'name')).toHaveAttribute('data-value', 'asha@duncit.test');
    expect(cell('u1:ANDROID', 'platform')).toHaveAttribute('data-value', 'Android app');
    expect(cell('u1:ANDROID', 'registered')).toHaveTextContent('Not registered');
    expect(cell('u1:ANDROID', 'registered')).toHaveAttribute('data-value', 'Not registered');
    expect(cell('u1:ANDROID', 'error')).toHaveAttribute('data-value', 'Microphone blocked');
    expect(cell('u2:IOS', 'platform')).toHaveAttribute('data-value', 'iPhone app');
    // A platform this screen does not know yet shows as the server sent it.
    expect(cell('u3:DESKTOP', 'platform')).toHaveAttribute('data-value', 'DESKTOP');
  });

  it('finds an agent by name', async () => {
    vobizTable.search = 'dev';
    renderWithProviders(<AgentsPanel />);
    await screen.findByTestId('row-u2:IOS');
    expect(screen.queryByTestId('row-u1:WEB')).not.toBeInTheDocument();
  });

  it('shows the loading, empty and error states', async () => {
    ops.q.CrmVoipAgents = { loading: true };
    const first = renderWithProviders(<AgentsPanel />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    first.unmount();
    ops.q.CrmVoipAgents = { data: { crmVoipAgents: [] } };
    const second = renderWithProviders(<AgentsPanel />);
    expect(await screen.findByText('No agent has signed in to calling from the CRM web or app yet.')).toBeInTheDocument();
    second.unmount();
    ops.q.CrmVoipAgents = { error: new Error('Only Tech can see this') };
    renderWithProviders(<AgentsPanel />);
    expect(screen.getByText('Only Tech can see this')).toBeInTheDocument();
  });
});
