import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { formatDateTime } from '@duncit/app-settings';
import { ALL_PERMISSIONS, accessAnswer, answerDialog, application, emergencyAnswer, fakeServer, pick, refuse, renderSimulator, sessionRow, type Answer } from '../mocks/simulator.mock';
import OverviewPage from '../../src/pages/app-web-simulator/overview';

const worker = (over: Record<string, unknown> = {}) => ({
  __typename: 'SimulatorWorkerLoad',
  kind: 'browser',
  configured: true,
  connected: true,
  version: '1.2.0',
  cpu_percent: 37,
  memory_mb: 512,
  memory_limit_mb: 4096,
  disk_free_mb: 20_480,
  active: 1,
  capacity: 4,
  ...over,
});

const figures = (over: Record<string, unknown> = {}) => ({
  simulatorOverview: {
    __typename: 'SimulatorOverview',
    active_sessions: 2,
    devices: 11,
    applications: 23,
    accounts: 9,
    recordings_today: 3,
    sign_ins_ok: 41,
    sign_ins_failed: 5,
    automation_runs: 16,
    automation_success_rate: 87.5,
    video_projects: 7,
    renders_pending: 1,
    renders_completed: 12,
    renders_failed: 4,
    tutorials_published: 6,
    storage_bytes: 1_572_864,
    workers: [worker(), worker({ kind: 'render', connected: false, version: '', cpu_percent: 0 })],
    warnings: [{ __typename: 'SimulatorWarning', code: 'DENIED_TODAY', count: 8 }],
    ...over,
  },
});

const event = (over: Record<string, unknown> = {}) => ({
  __typename: 'SimulatorEvent',
  id: 'e1',
  at: '2026-12-01T09:00:00.000Z',
  category: 'SESSION',
  type: 'LAUNCH',
  result: 'OK',
  actor_name: 'Meera Iyer',
  actor_kind: 'HUMAN',
  application_key: 'mweb',
  environment: 'STAGING',
  message: '',
  ...over,
});

function start(over: Record<string, Answer> = {}) {
  const server = fakeServer({
    TechMySimulatorAccess: accessAnswer(),
    TechSimulatorEmergency: emergencyAnswer(),
    TechSimulatorApplications: { simulatorApplications: [application(), application({ id: 'a2', environment: 'PRODUCTION' }), application({ id: 'a3', key: 'finance', name: 'Finance' })] },
    TechSimulatorOverview: figures(),
    TechSimulatorLiveSessions: { simulatorLiveSessions: [sessionRow()] },
    TechSimulatorRecentActivity: { simulatorLogsTable: { __typename: 'SimulatorEventPage', rows: [event(), event({ id: 'e2', actor_name: '', actor_kind: 'SYSTEM', result: 'DENIED', message: 'Not assigned', application_key: '' })] } },
    TechSimulatorCloseSession: { closeSimulatorSession: { __typename: 'SimulatorSession', id: 's1', status: 'CLOSED', live: false, ended_at: null, close_reason: '' } },
    ...over,
  });
  renderSimulator(<OverviewPage />, server);
  return server;
}

const card = async (label: string) => (await screen.findByText(label)).closest('.MuiCard-root') as HTMLElement;
const section = async (title: string) => (await screen.findByText(title)).closest('.MuiCard-root') as HTMLElement;

describe('the figures', () => {
  it.each([
    ['Open sessions', '2'],
    ['Applications', '23'],
    ['Device profiles', '11'],
    ['Saved accounts', '9'],
    ['Recordings today', '3'],
    ['Sign-ins that worked', '41'],
    ['Sign-ins that failed', '5'],
    ['Scenario runs', '16'],
    ['Scenario success rate', '87.5%'],
    ['Videos', '7'],
    ['Renders waiting', '1'],
    ['Renders done', '12'],
    ['Renders failed', '4'],
    ['Learnings published', '6'],
    ['Storage used', '1.5 MB'],
  ])('shows %s as the server counted it', async (label, value) => {
    start();
    await screen.findByText('Storage used');
    const cards = screen.getAllByText(label).map((found) => found.closest('.MuiCard-root') as HTMLElement);
    expect(cards.some((found) => within(found).queryByText(value) !== null)).toBe(true);
  });

  it('shows a dash for a rate with no runs behind it, never a zero', async () => {
    start({ TechSimulatorOverview: figures({ automation_runs: 0, automation_success_rate: null }) });
    expect(await card('Scenario success rate')).toHaveTextContent('—');
  });

  it('shows why they could not be read', async () => {
    start({ TechSimulatorOverview: refuse('The overview is not answering.') });
    expect(await screen.findByText('The overview is not answering.')).toBeInTheDocument();
    expect(screen.queryByText('Storage used')).not.toBeInTheDocument();
  });
});

describe('the filters', () => {
  it('ask the server again for the range, the environment and the application chosen', async () => {
    const server = start();
    await screen.findByText('Storage used');
    expect(server.calls('TechSimulatorOverview')[0]).toEqual({ days: 7, environment: null, application_key: null });
    await pick('Range', 'Last 90 days');
    await pick('Application', 'Finance');
    await waitFor(() => expect(server.calls('TechSimulatorOverview').at(-1)).toEqual({ days: 90, environment: null, application_key: 'finance' }));
    await waitFor(() => expect(server.calls('TechSimulatorRecentActivity').at(-1).query.filters).toEqual([{ field: 'application_key', op: 'eq', value: 'finance' }]));
    // Another environment is another list, so the application is chosen again.
    await pick('Environment', 'Production');
    await waitFor(() => expect(server.calls('TechSimulatorOverview').at(-1)).toEqual({ days: 90, environment: 'PRODUCTION', application_key: null }));
    expect(server.calls('TechSimulatorRecentActivity').at(-1).query.filters).toEqual([{ field: 'environment', op: 'eq', value: 'PRODUCTION' }]);
  });

  it('list one application once, however many environments it has, and only those of the chosen one', async () => {
    start();
    await screen.findByText('Storage used');
    const names = async () => {
      fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Application' }));
      const list = await screen.findByRole('listbox');
      const found = within(list).getAllByRole('option').map((option) => option.textContent);
      fireEvent.keyDown(list, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
      return found;
    };
    expect(await names()).toEqual(['Every application', 'Duncit mWeb', 'Finance']);
    await pick('Environment', 'Production');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(await names()).toEqual(['Every application', 'Duncit mWeb']);
  });
});

describe('the workers', () => {
  it('show their load when they answer', async () => {
    start();
    const browser = await section('Browser worker');
    expect(browser).toHaveTextContent('Connected');
    expect(browser).toHaveTextContent('1 of 4');
    expect(browser).toHaveTextContent('37%');
    expect(browser).toHaveTextContent('512 MB of 4.0 GB');
    expect(browser).toHaveTextContent('20 GB');
  });

  it('show no figures when they do not, and say whether they were ever set up', async () => {
    start({ TechSimulatorOverview: figures({ workers: [worker({ connected: false }), worker({ kind: 'render', connected: false, configured: false })] }) });
    expect(await section('Browser worker')).toHaveTextContent('Not connected');
    expect(await section('Render worker')).toHaveTextContent('Not set up');
    expect(screen.getAllByText('There are no figures while the worker does not answer.')).toHaveLength(2);
    expect(screen.queryByText('37%')).not.toBeInTheDocument();
  });
});

describe('what needs attention', () => {
  it('names each warning with its count', async () => {
    start();
    expect(await screen.findByTestId('simulator-warning-DENIED_TODAY')).toHaveTextContent('Requests were refused in the last 24 hours (8)');
  });

  it('says when there is none', async () => {
    start({ TechSimulatorOverview: figures({ warnings: [] }) });
    expect(await screen.findByText('Nothing needs attention.')).toBeInTheDocument();
  });

  it('is not shown to somebody who may not read security records', async () => {
    start({ TechMySimulatorAccess: accessAnswer(['simulator.view']), TechSimulatorOverview: figures({ warnings: [] }) });
    await screen.findByText('Storage used');
    expect(screen.queryByText('Security warnings')).not.toBeInTheDocument();
  });

  it('shows the emergency stop, and only while it is on', async () => {
    start({ TechSimulatorEmergency: emergencyAnswer(true) });
    expect(await screen.findByTestId('simulator-emergency-stop')).toBeInTheDocument();
  });

  it('shows no emergency stop while there is none', async () => {
    start();
    await screen.findByText('Storage used');
    expect(screen.queryByTestId('simulator-emergency-stop')).not.toBeInTheDocument();
  });
});

describe('open sessions on the overview', () => {
  it('can be closed, and the figures are read again', async () => {
    const server = start();
    fireEvent.click(await screen.findByRole('button', { name: 'Close Duncit mWeb on Pixel 9' }));
    const before = server.calls('TechSimulatorOverview').length;
    await answerDialog('Close session');
    await waitFor(() => expect(server.calls('TechSimulatorOverview').length).toBeGreaterThan(before));
    expect(await screen.findByText('No session is open')).toBeInTheDocument();
  });
});

describe('recent activity', () => {
  it('lists the newest lines with who did them and how they went', async () => {
    const server = start();
    const recent = within(await section('Recent activity'));
    expect(await recent.findByText('SESSION · LAUNCH · mweb · STAGING')).toBeInTheDocument();
    expect(recent.getByText(`${formatDateTime('2026-12-01T09:00:00.000Z')}, Meera Iyer`)).toBeInTheDocument();
    expect(recent.getByText(`${formatDateTime('2026-12-01T09:00:00.000Z')}, System`)).toBeInTheDocument();
    expect(recent.getByText('Refused')).toBeInTheDocument();
    expect(recent.getByText('Not assigned')).toBeInTheDocument();
    expect(recent.getByRole('link', { name: 'See all logs' })).toHaveAttribute('href', '/app-web-simulator/logs');
    expect(server.calls('TechSimulatorRecentActivity')[0]).toEqual({ query: { page: 1, page_size: 10, sort_by: 'at', sort_dir: 'desc', filters: [] } });
  });

  it('says when nothing has happened, and why it could not be read', async () => {
    start({ TechSimulatorRecentActivity: { simulatorLogsTable: { __typename: 'SimulatorEventPage', rows: [] } } });
    expect(await screen.findByText('Nothing has happened yet')).toBeInTheDocument();
  });

  it('shows why it could not be read', async () => {
    start({ TechSimulatorRecentActivity: refuse('The logs are not answering.') });
    expect(await screen.findByText('The logs are not answering.')).toBeInTheDocument();
  });

  it('is never asked for by somebody who may not read the logs', async () => {
    const server = start({ TechMySimulatorAccess: accessAnswer(ALL_PERMISSIONS.filter((permission) => permission !== 'simulator.logs.view')) });
    await screen.findByText('Storage used');
    expect(screen.queryByText('Recent activity')).not.toBeInTheDocument();
    expect(server.calls('TechSimulatorRecentActivity')).toEqual([]);
  });
});
