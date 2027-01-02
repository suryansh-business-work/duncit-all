import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { application, choose, holds, refusal, settings, type } from '../mocks/simulator-admin.mock';

const spies = vi.hoisted(() => ({ client: { query: vi.fn() } }));
vi.mock('@apollo/client/react', async (io) => ({ ...(await (await import('../mocks/ops')).apolloOpsFactory(io)), useApolloClient: () => spies.client }));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import SettingsPage from '../../src/pages/app-web-simulator/settings';
import { applicationSchema, BLANK_APPLICATION, toApplicationForm, toApplicationInput, type ApplicationForm, type ApplicationMessages } from '../../src/pages/app-web-simulator/settings/applications/application';
import { buildApplicationColumns } from '../../src/pages/app-web-simulator/settings/applications/columns';
import { toSettingsForm } from '../../src/pages/app-web-simulator/settings/general/settings-form';

const SETTINGS = 'TechSimulatorAdminSettings';
const UPDATE = 'TechSimulatorAdminUpdateSettings';
const STOP = 'TechSimulatorAdminEmergencyStop';
const refetch = vi.fn();

beforeEach(() => {
  resetOps();
  refetch.mockReset().mockResolvedValue({});
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  spies.client.query.mockReset();
  spies.client.query.mockImplementation(async () => ({ data: { simulatorApplicationsTable: { rows: ops.tableRows, total: ops.tableRows.length } } }));
  ops.tableRows = [application()];
  ops.q[SETTINGS] = { data: { simulatorSettings: settings() }, refetch };
  holds('simulator.settings.manage');
});

const save = () => fireEvent.click(screen.getByTestId('form-actions-row-submit'));

describe('general settings', () => {
  it('waits, and then says why they could not be read', () => {
    ops.q[SETTINGS] = { loading: true };
    const { unmount } = renderWithProviders(<SettingsPage />);
    expect(screen.queryByText('Emergency stop')).not.toBeInTheDocument();
    unmount();
    ops.q[SETTINGS] = { error: new Error('Not allowed') };
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText('Not allowed')).toBeInTheDocument();
  });

  it('saves everything at once, as the server keeps it', async () => {
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText(/Last changed .* by Asha Rao/)).toBeInTheDocument();
    type(screen.getByLabelText('Sessions at once'), '4');
    type(screen.getByLabelText('Always hidden elements'), '.secret\n .card \n');
    type(screen.getByLabelText('Shared resource hosts'), 'IK.imagekit.io\nik.imagekit.io');
    fireEvent.click(screen.getByLabelText('Allow production applications'));
    await choose('Frame rate', '60 frames a second');
    save();
    await waitFor(() => expect(mutation(UPDATE)).toHaveBeenCalled());
    const { emergency_stop: _stop, updated_at: _at, updated_by_name: _by, ...stored } = settings();
    expect(mutation(UPDATE).mock.calls[0][0].variables.input).toEqual({
      ...stored,
      limits: { ...stored.limits, max_sessions: 4 },
      recording: { ...stored.recording, default_fps: 60, privacy_selectors: ['.secret', '.card'] },
      production: { enabled: true },
      resource_hosts: ['ik.imagekit.io'],
    });
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(ops.notifySuccess).toHaveBeenCalledWith('Saved');
  });

  it.each([
    ['Sessions at once', '9', 'Enter a whole number from 1 to 8.'],
    ['Security logs (days)', '89', 'Enter a whole number from 90 to 2555.'],
    ['AI steps per session', '5001', 'Enter a whole number from 10 to 5000.'],
    ['Brand color', '#abc', 'Use a color such as #F82C2E.'],
    ['Shared resource hosts', 'localhost', 'Use host names such as example.com, without a path.'],
  ])('holds %s to its bounds', async (label, value, message) => {
    renderWithProviders(<SettingsPage />);
    type(screen.getByLabelText(label), value);
    save();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(mutation(UPDATE)).not.toHaveBeenCalled();
  });

  it('reports a refusal and does not read again', async () => {
    ops.mut[UPDATE] = vi.fn().mockRejectedValue(refusal('Use a host name without a path'));
    renderWithProviders(<SettingsPage />);
    save();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Use a host name without a path'));
    expect(refetch).not.toHaveBeenCalled();
  });

  it('says nothing about a last change that never was, and falls back on a frame rate it can show', () => {
    ops.q[SETTINGS] = { data: { simulatorSettings: settings({ updated_at: '' }) }, refetch };
    renderWithProviders(<SettingsPage />);
    expect(screen.queryByText(/Last changed/)).not.toBeInTheDocument();
    const odd = settings();
    expect(toSettingsForm({ ...odd, recording: { ...odd.recording, default_fps: 25 } }).recording.default_fps).toBe('30');
  });
});

describe('the emergency stop', () => {
  it('stops only after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<SettingsPage />);
    const stop = screen.getByLabelText('Stop everything');
    fireEvent.click(stop);
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledWith(expect.objectContaining({ destructive: true })));
    expect(mutation(STOP)).not.toHaveBeenCalled();
    fireEvent.click(stop);
    await waitFor(() => expect(mutation(STOP)).toHaveBeenCalledWith({ variables: { stopped: true } }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(ops.notifySuccess).toHaveBeenCalledWith('The simulator is stopped.');
  });

  it('shows that it is stopped, and lifts it', async () => {
    ops.q[SETTINGS] = { data: { simulatorSettings: settings({ emergency_stop: true }) }, refetch };
    ops.confirm.mockResolvedValue(true);
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText(/Nobody can start a session/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Stop everything'));
    await waitFor(() => expect(mutation(STOP)).toHaveBeenCalledWith({ variables: { stopped: false } }));
    expect(ops.confirm.mock.calls[0][0]).not.toHaveProperty('destructive');
  });

  it('reports a refusal', async () => {
    ops.confirm.mockResolvedValue(true);
    ops.mut[STOP] = vi.fn().mockRejectedValue(refusal('The worker did not answer'));
    renderWithProviders(<SettingsPage />);
    fireEvent.click(screen.getByLabelText('Stop everything'));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The worker did not answer'));
    expect(refetch).not.toHaveBeenCalled();
  });
});

describe('applications', () => {
  const CREATE = 'TechSimulatorAdminCreateApplication';
  const CHANGE = 'TechSimulatorAdminUpdateApplication';
  const SWITCH = 'TechSimulatorAdminSetApplicationEnabled';
  const CHECK = 'TechSimulatorAdminCheckApplication';
  const start = () => renderWithProviders(<SettingsPage />, { initialEntries: ['/?selectedtab=applications'] });
  const rowOf = (id = 'app-1') => screen.findByTestId(`tech-simulator-applications-row-${id}`);
  const loads = () => spies.client.query.mock.calls.length;
  const pick = async (action: string) => {
    fireEvent.click(within(await rowOf()).getByTestId('row-actions-menu'));
    fireEvent.click(await screen.findByTestId(`row-actions-menu-${action}`));
  };
  const submit = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByTestId('form-actions-row-submit'));

  it('marks a production row', async () => {
    ops.tableRows = [application(), application({ id: 'app-2', environment: 'PRODUCTION', name: 'Duncit live' })];
    start();
    expect(within(await rowOf('app-2')).getByTestId('WarningAmberIcon')).toBeInTheDocument();
    expect(within(await rowOf()).queryByTestId('WarningAmberIcon')).not.toBeInTheDocument();
    expect(within(await rowOf()).getByText('Answers')).toBeInTheDocument();
    const value = (field: string) => buildApplicationColumns((key) => key, { onEdit: vi.fn(), onCheck: vi.fn(), onToggle: vi.fn() }).find((column) => column.field === field)?.valueGetter?.(application());
    expect([value('kind'), value('health_status'), value('health_checked_at')]).toEqual(['simulatorAdmin.applications.kind.app', 'simulatorAdmin.applications.health.up', '—']);
  });

  it('asks before it switches one off', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    start();
    const toggle = within(await rowOf()).getByLabelText('Switch Duncit on or off');
    const before = loads();
    fireEvent.click(toggle);
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation(SWITCH)).not.toHaveBeenCalled();
    fireEvent.click(toggle);
    await waitFor(() => expect(mutation(SWITCH)).toHaveBeenCalledWith({ variables: { id: 'app-1', enabled: false } }));
    await waitFor(() => expect(loads()).toBeGreaterThan(before));
  });

  it('switches one on at once, and reports a refusal', async () => {
    ops.tableRows = [application({ enabled: false })];
    ops.mut[SWITCH] = vi.fn().mockRejectedValue(refusal('Application not found'));
    start();
    fireEvent.click(within(await rowOf()).getByLabelText('Switch Duncit on or off'));
    await waitFor(() => expect(ops.mut[SWITCH]).toHaveBeenCalledWith({ variables: { id: 'app-1', enabled: true } }));
    expect(ops.confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Application not found'));
  });

  it.each([
    ['UP', 200, 'notifySuccess', 'Duncit answers: 200 in 80 ms.'],
    ['DOWN', 0, 'notifyError', 'Duncit does not answer: 0 after 80 ms.'],
  ] as const)('says how a %s application answered', async (health_status, health_code, toast, text) => {
    ops.mut[CHECK] = vi.fn().mockResolvedValue({ data: { checkSimulatorApplication: { id: 'app-1', health_status, health_code, health_ms: 80 } } });
    start();
    await pick('check');
    await waitFor(() => expect(ops[toast]).toHaveBeenCalledWith(text));
  });

  it('reports a check that could not be made', async () => {
    ops.mut[CHECK] = vi.fn().mockRejectedValue(refusal('Application not found'));
    start();
    await rowOf();
    const before = loads();
    await pick('check');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Application not found'));
    expect(loads()).toBe(before);
  });

  it('adds one, switched off until somebody says otherwise', async () => {
    start();
    await rowOf();
    fireEvent.click(screen.getByRole('button', { name: 'Add application' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add an application' });
    expect(within(dialog).getByLabelText(/^Name/)).toHaveAccessibleDescription('How this application is listed in the simulator.');
    expect(within(dialog).getByRole('switch', { name: 'Recording allowed' })).toHaveAccessibleDescription('When off, sessions in this application cannot be recorded.');
    expect(within(dialog).getByRole('switch', { name: 'AI may operate it' })).toHaveAccessibleDescription('When off, only manual sessions can be started here.');
    expect(within(dialog).getByText('Whether this is an app, a portal or a website.')).toBeInTheDocument();
    expect(within(dialog).getByText('A production session has to be confirmed first and is read-only unless changes are allowed.')).toBeInTheDocument();
    expect(within(dialog).getByText('How people sign in here. Only saved accounts of these kinds can be used.')).toBeInTheDocument();
    expect(within(dialog).getByText('For your team. It changes nothing in a session.')).toBeInTheDocument();
    type(within(dialog).getByLabelText(/^Name/), 'Partners');
    type(within(dialog).getByLabelText(/^Key/), 'partners');
    type(within(dialog).getByLabelText(/^Address/), 'https://staging.partners.duncit.com');
    type(within(dialog).getByLabelText(/^Allowed hosts/), 'staging.partners.duncit.com');
    submit(dialog);
    await waitFor(() => expect(mutation(CREATE)).toHaveBeenCalled());
    expect(mutation(CREATE).mock.calls[0][0].variables.input).toMatchObject({ key: 'partners', enabled: false, auth_types: ['GUEST'], navigation_hosts: ['staging.partners.duncit.com'], resource_hosts: [] });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog on a refused edit, and warns on production', async () => {
    ops.mut[CHANGE] = vi.fn().mockRejectedValue(refusal('That application already exists in this environment.', 'CONFLICT'));
    start();
    await pick('edit');
    const dialog = await screen.findByRole('dialog', { name: 'Edit application' });
    submit(dialog);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('That application already exists in this environment.'));
    expect(ops.mut[CHANGE].mock.calls[0][0].variables).toMatchObject({ id: 'app-1', input: { auth_types: ['GUEST', 'EMAIL_PASSWORD'], allowed_roles: ['TESTS_MANAGER'] } });
    await choose(/^Environment/, 'Production');
    expect(within(dialog).getByText(/Real customers use it/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('the application rules', () => {
  const m = {
    ...Object.fromEntries(['key', 'url', 'path', 'baseHost', 'httpsOnly', 'localHost', 'signIn', 'stagingHost', 'productionHost', 'pickOne', 'hosts'].map((name) => [name, name])),
    length: () => 'length',
    lineLength: () => 'lineLength',
    lineCount: () => 'lineCount',
  } as unknown as ApplicationMessages;
  const good: ApplicationForm = { ...BLANK_APPLICATION, key: 'mweb', name: 'Duncit', base_url: 'https://staging.duncit.com', navigation_hosts: 'staging.duncit.com' };
  const problems = (over: Partial<ApplicationForm>) => applicationSchema(m).safeParse({ ...good, ...over }).error?.issues.map((issue) => issue.message) ?? [];

  it('accepts a guest application on staging', () => expect(problems({})).toEqual([]));

  it.each<[string, Partial<ApplicationForm>, string]>([
    ['an address that is not one', { base_url: 'duncit' }, 'url'],
    ['an address of another kind', { base_url: 'ftp://staging.duncit.com' }, 'url'],
    ['an API address that is not one', { graphql_url: 'graphql' }, 'url'],
    ['a path without a slash', { login_path: 'login' }, 'path'],
    ['no hosts', { navigation_hosts: '' }, 'pickOne'],
    ['no way to sign in', { auth_types: [] }, 'pickOne'],
    ['an address on another host', { navigation_hosts: 'staging.example.com' }, 'baseHost'],
    ['plain http away from this machine', { base_url: 'http://staging.duncit.com' }, 'httpsOnly'],
    ['a local host away from this machine', { resource_hosts: 'localhost' }, 'localHost'],
    ['a sign-in with nothing to sign in to', { auth_types: ['EMAIL_PASSWORD'] }, 'signIn'],
    ['a staging host in production', { environment: 'PRODUCTION' }, 'stagingHost'],
    ['a production host on staging', { resource_hosts: 'server.duncit.com' }, 'productionHost'],
  ])('refuses %s', (_name, over, message) => expect(problems(over)).toContain(message));

  it('lets a local application use http and this machine', () => {
    expect(problems({ environment: 'LOCAL', base_url: 'http://localhost:5173', navigation_hosts: 'localhost' })).toEqual([]);
    expect(problems({ auth_types: ['EMAIL_PASSWORD'], login_path: '/login', storage_key: 'token', graphql_url: 'https://staging.server.duncit.com/graphql' })).toEqual([]);
  });

  it('keeps a kind it does not know as an app, and drops a method the server has not', () => {
    expect(toApplicationForm(application({ kind: 'KIOSK' })).kind).toBe('APP');
    expect(toApplicationInput({ ...good, auth_types: ['GUEST', 'MAGIC'] }).auth_types).toEqual(['GUEST']);
  });
});
