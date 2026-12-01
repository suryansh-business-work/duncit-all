import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { formatDateTime } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import {
  ALL_PERMISSIONS,
  accessAnswer,
  account,
  answerDialog,
  application,
  device,
  emergencyAnswer,
  fakeServer,
  pick,
  refuse,
  renderSimulator,
  sessionRow,
  type Answer,
} from '../mocks/simulator.mock';
import LaunchPage from '../../src/pages/app-web-simulator/launch';
import { isUsable } from '../../src/pages/app-web-simulator/launch/accounts';
import { toSessionInput } from '../../src/pages/app-web-simulator/launch/session-form';
import { BLANK_SESSION, sessionSchema } from '../../src/pages/app-web-simulator/launch/session-form/session.types';

const PATH = '/app-web-simulator/launch';

function start(over: Record<string, Answer> = {}, sessions: Record<string, unknown>[] = []) {
  const server = fakeServer({
    TechMySimulatorAccess: accessAnswer(),
    TechSimulatorEmergency: emergencyAnswer(),
    TechSimulatorApplications: {
      simulatorApplications: [
        application(),
        application({ id: 'a2', key: 'mweb', environment: 'PRODUCTION', name: 'Duncit mWeb live' }),
        application({ id: 'a3', key: 'finance', name: 'Finance', auth_types: ['EMAIL_PASSWORD'], device_categories: ['DESKTOP'], ai_allowed: false }),
      ],
    },
    TechSimulatorLaunchDevices: { simulatorDevices: [device(), device({ id: 'd2', name: 'Laptop', category: 'DESKTOP', width: 1440, height: 900 })] },
    TechSimulatorLaunchAccounts: { simulatorAccounts: [account(), account({ id: 'acc2', label: 'Automation only', allowed_operations: ['AUTOMATION'] }), account({ id: 'acc3', label: 'Expired', expired: true })] },
    TechSimulatorLiveSessions: { simulatorLiveSessions: sessions },
    TechSimulatorSessionsTable: { simulatorSessionsTable: { __typename: 'SimulatorSessionPage', rows: sessions, total: sessions.length } },
    TechSimulatorCreateSession: { createSimulatorSession: { __typename: 'SimulatorSession', id: 's9' } },
    TechSimulatorCloseSession: { closeSimulatorSession: { __typename: 'SimulatorSession', id: 's1', status: 'CLOSED', live: false, ended_at: '2026-12-01T10:00:00.000Z', close_reason: 'REQUESTED' } },
    ...over,
  });
  return { server, ...renderSimulator(<LaunchPage />, server, { path: PATH }) };
}

const form = () => screen.findByRole('form', { name: 'Launch a session' });
const launch = () => fireEvent.click(screen.getByRole('button', { name: 'Launch' }));
const created = (server: ReturnType<typeof start>['server']) => server.calls('TechSimulatorCreateSession');

async function chooseTarget(app = 'Duncit mWeb') {
  await form();
  await pick(/^Application/, app);
  await pick(/^Device/, /Pixel 9/);
}

beforeEach(() => {
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('launching a session', () => {
  it('starts on staging, says it is web emulation, and asks for what is missing without calling the server', async () => {
    const { server } = start();
    const body = within(await form());
    expect(body.getByRole('combobox', { name: 'Environment' })).toHaveTextContent('Staging');
    expect(body.getByText('This is web emulation in a real browser. It is not a native iOS or Android emulator.')).toBeInTheDocument();
    launch();
    expect(await screen.findByText('Choose an application.')).toBeInTheDocument();
    expect(screen.getByText('Choose a device.')).toBeInTheDocument();
    expect(screen.getByText('Choose an account.')).toBeInTheDocument();
    expect(created(server)).toEqual([]);
  });

  it('launches with every choice the person made and opens the workspace', async () => {
    const { server } = start();
    await chooseTarget();
    await pick('Mode', 'Person and AI');
    await waitFor(() => expect(screen.getByRole('combobox', { name: /^Account/ })).not.toHaveAttribute('aria-disabled'));
    await pick(/^Account/, /Automation only/);
    await pick('Browser', 'WebKit');
    await pick('Orientation', 'Landscape');
    await pick('Network', 'Slow 3G');
    fireEvent.change(screen.getByLabelText('Start path'), { target: { value: ' /pods ' } });
    launch();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app-web-simulator/launch/s9'));
    expect(created(server)).toEqual([
      {
        input: {
          application_id: 'a1',
          device_id: 'd1',
          account_id: 'acc2',
          mode: 'HYBRID',
          browser: 'WEBKIT',
          orientation: 'LANDSCAPE',
          network_profile: 'SLOW_3G',
          start_path: '/pods',
          confirm_production: false,
          allow_changes: false,
        },
      },
    ]);
    expect(server.calls('TechSimulatorLaunchAccounts')[0]).toEqual({ application_key: 'mweb', environment: 'STAGING' });
  });

  it('launches a guest with the device’s own browser and network', async () => {
    const { server } = start();
    await chooseTarget();
    await pick(/^Account/, 'Guest, not signed in');
    launch();
    await waitFor(() => expect(created(server)).toHaveLength(1));
    expect(created(server)[0].input).toMatchObject({ account_id: null, browser: null, network_profile: null, orientation: 'PORTRAIT', mode: 'MANUAL' });
  });

  it('stays on the page with the server’s reason when it refuses', async () => {
    start({ TechSimulatorCreateSession: refuse('Every simulator is in use. Try again when one is closed.') });
    await chooseTarget();
    await pick(/^Account/, 'Guest, not signed in');
    launch();
    expect(await screen.findByText('Every simulator is in use. Try again when one is closed.')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent(PATH);
    expect(screen.getByRole('button', { name: 'Launch' })).toBeEnabled();
  });

  it('refuses a start path that is not one, and takes it once it is', async () => {
    const { server } = start();
    await chooseTarget();
    await pick(/^Account/, 'Guest, not signed in');
    const path = screen.getByLabelText('Start path');
    fireEvent.change(path, { target: { value: 'pods here' } });
    launch();
    expect(await screen.findByText('Start with / and leave out spaces.')).toBeInTheDocument();
    fireEvent.change(path, { target: { value: `/${'a'.repeat(300)}` } });
    expect(await screen.findByText('Keep the path within 300 characters.')).toBeInTheDocument();
    expect(created(server)).toEqual([]);
    fireEvent.change(path, { target: { value: `/${'a'.repeat(299)}` } });
    await waitFor(() => expect(screen.queryByText('Keep the path within 300 characters.')).not.toBeInTheDocument());
    launch();
    await waitFor(() => expect(created(server)).toHaveLength(1));
  });
});

describe('what may be chosen', () => {
  it('lists only the applications of the environment, and no environment that has none', async () => {
    start();
    await form();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Environment' }));
    const list = within(await screen.findByRole('listbox'));
    expect(list.getByRole('option', { name: 'Development' })).toHaveAttribute('aria-disabled', 'true');
    expect(list.getByRole('option', { name: 'Staging' })).not.toHaveAttribute('aria-disabled');
    fireEvent.click(list.getByRole('option', { name: 'Production' }));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Application/ }));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Duncit mWeb live']);
  });

  it('keeps staging selectable even with nothing in it', async () => {
    start({ TechSimulatorApplications: { simulatorApplications: [] } });
    await form();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Environment' }));
    expect(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Staging' })).not.toHaveAttribute('aria-disabled');
  });

  it('offers only the devices an application is opened on, and clears one it is not', async () => {
    start();
    await chooseTarget();
    expect(screen.getByRole('combobox', { name: /^Device/ })).toHaveTextContent('Pixel 9 (412 × 915)');
    await pick(/^Application/, 'Finance');
    expect(screen.getByRole('combobox', { name: /^Device/ })).not.toHaveTextContent('Pixel 9');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Device/ }));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Laptop (1440 × 900)']);
  });

  it('goes back to manual for an application AI may not operate', async () => {
    start();
    await chooseTarget();
    await pick('Mode', 'AI');
    await pick(/^Application/, 'Finance');
    expect(screen.getByRole('combobox', { name: 'Mode' })).toHaveTextContent('Manual');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Mode' }));
    expect(within(await screen.findByRole('listbox')).getByRole('option', { name: 'AI' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('offers no AI to somebody who may not run automation', async () => {
    start({ TechMySimulatorAccess: accessAnswer(ALL_PERMISSIONS.filter((permission) => permission !== 'simulator.automation.execute')) });
    await form();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Mode' }));
    expect(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Person and AI' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('lists the accounts that may be used in this mode, and Guest only where the application takes guests', async () => {
    start();
    expect(within(await form()).getByText('Choose an application first.')).toBeInTheDocument();
    await pick(/^Application/, 'Duncit mWeb');
    expect(await screen.findByText('The password stays on the server. You never see it.')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Account/ }));
    const options = within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['Guest, not signed in', 'Host account · Host · 98•••••10']);
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    await pick(/^Application/, 'Finance');
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: /^Account/ }));
    expect(within(await screen.findByRole('listbox')).queryByRole('option', { name: 'Guest, not signed in' })).not.toBeInTheDocument();
  });

  it('says when there is no account to use', async () => {
    start({ TechSimulatorLaunchAccounts: { simulatorAccounts: [] } });
    await form();
    await pick(/^Application/, 'Finance');
    expect(screen.getByText('Loading accounts…')).toBeInTheDocument();
    expect(await screen.findByText('No saved account can be used here in this mode. Ask for one in the Credential Vault.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^Account/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('never asks for accounts on behalf of somebody who may not use them', async () => {
    const { server } = start({ TechMySimulatorAccess: accessAnswer(['simulator.view', 'simulator.launch', 'simulator.credentials.view_metadata']) });
    await form();
    await pick(/^Application/, 'Finance');
    expect(await screen.findByText('This application needs a saved account, and you may not use saved accounts.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorLaunchAccounts')).toEqual([]);
  });

  it('shows why the accounts could not be read', async () => {
    start({ TechSimulatorLaunchAccounts: refuse('You may not see accounts.', 'FORBIDDEN') });
    await form();
    await pick(/^Application/, 'Finance');
    expect(await screen.findByText('You may not see accounts.')).toBeInTheDocument();
  });

  it.each([
    [account(), 'MANUAL', true],
    [account({ status: 'REVOKED' }), 'MANUAL', false],
    [account({ expired: true }), 'MANUAL', false],
    [account({ allowed_operations: ['MANUAL'] }), 'AI', false],
    [account({ allowed_operations: ['AUTOMATION'] }), 'HYBRID', true],
  ] as const)('judges an account by its status, its age and what it may be used for (%#)', (row, mode, expected) => {
    expect(isUsable(row as never, mode)).toBe(expected);
  });
});

describe('production', () => {
  const choose = async () => {
    await form();
    await pick('Environment', 'Production');
    await pick(/^Application/, 'Duncit mWeb live');
    await pick(/^Device/, /Pixel 9/);
    await pick(/^Account/, 'Guest, not signed in');
  };

  it('warns, and opens nothing until the person confirms', async () => {
    const { server } = start();
    await form();
    expect(screen.queryByTestId('simulator-production-warning')).not.toBeInTheDocument();
    await choose();
    expect(screen.getByTestId('simulator-production-warning')).toHaveTextContent('This is the live application');
    expect(screen.queryByRole('switch', { name: 'Allow changes' })).not.toBeInTheDocument();
    launch();
    expect(await screen.findByText('Confirm that this opens production.')).toBeInTheDocument();
    expect(created(server)).toEqual([]);
    fireEvent.click(screen.getByRole('switch', { name: 'I understand this opens production' }));
    launch();
    await waitFor(() => expect(created(server)).toHaveLength(1));
    expect(created(server)[0].input).toMatchObject({ application_id: 'a2', confirm_production: true, allow_changes: false });
  });

  it('lets somebody who may change production allow it, and forgets both answers when they leave production', async () => {
    const { server } = start({ TechMySimulatorAccess: accessAnswer([...ALL_PERMISSIONS, 'simulator.production.mutate']) });
    await choose();
    fireEvent.click(screen.getByRole('switch', { name: 'I understand this opens production' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Allow changes' }));
    await pick('Environment', 'Staging');
    expect(screen.queryByTestId('simulator-production-warning')).not.toBeInTheDocument();
    await choose();
    expect(screen.getByRole('switch', { name: 'I understand this opens production' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Allow changes' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('switch', { name: 'I understand this opens production' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Allow changes' }));
    launch();
    await waitFor(() => expect(created(server)).toHaveLength(1));
    expect(created(server)[0].input).toMatchObject({ confirm_production: true, allow_changes: true });
  });

  it('sends neither answer for any other environment', () => {
    expect(toSessionInput({ ...BLANK_SESSION, confirm_production: true, allow_changes: true })).toMatchObject({ confirm_production: false, allow_changes: false });
  });

  it('takes an unconfirmed launch everywhere but production', () => {
    const schema = sessionSchema({ applicationRequired: 'a', deviceRequired: 'd', accountRequired: 'c', startPath: 'p', startPathLong: 'l', confirmProduction: 'production' });
    const values = { ...BLANK_SESSION, application_id: 'a1', device_id: 'd1', account_id: 'GUEST' };
    expect(schema.safeParse(values).success).toBe(true);
    expect(schema.safeParse({ ...values, environment: 'PRODUCTION' }).success).toBe(false);
  });
});

describe('when nothing can be launched', () => {
  it('shows the emergency stop and takes the button away', async () => {
    start({ TechSimulatorEmergency: emergencyAnswer(true) });
    expect(await screen.findByTestId('simulator-emergency-stop')).toHaveTextContent('The simulator is stopped');
    await form();
    expect(screen.getByRole('button', { name: 'Launch' })).toBeDisabled();
  });

  it('shows why the choices could not be read', async () => {
    start({ TechSimulatorApplications: refuse('The registry is not answering.') });
    expect(await screen.findByText('The registry is not answering.')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Launch a session' })).not.toBeInTheDocument();
  });

  it('shows why the devices could not be read', async () => {
    start({ TechSimulatorLaunchDevices: refuse('No devices today.') });
    expect(await screen.findByText('No devices today.')).toBeInTheDocument();
  });
});

describe('open sessions', () => {
  it('says when none is open', async () => {
    start();
    expect(await screen.findByText('No session is open')).toBeInTheDocument();
    expect(screen.getByText('The browsers you have open now.')).toBeInTheDocument();
  });

  it('lists each with whose it is, and leads to its workspace', async () => {
    start({ TechMySimulatorAccess: accessAnswer(ALL_PERMISSIONS, true) }, [sessionRow(), sessionRow({ id: 's2', account_label: '', status: 'AUTHENTICATION_REQUIRED', device_name: 'iPhone 18' })]);
    const items = await screen.findAllByRole('listitem');
    expect(await screen.findByText('Every browser that is open now, yours and other people’s.')).toBeInTheDocument();
    expect(items[0]).toHaveTextContent(`Opened by Meera Iyer as Host account, ${formatDateTime('2026-12-01T09:00:00.000Z')}`);
    expect(items[1]).toHaveTextContent('Guest, not signed in');
    expect(items[1]).toHaveTextContent('Waiting for sign-in');
    fireEvent.click(screen.getByRole('link', { name: 'Open Duncit mWeb on iPhone 18' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app-web-simulator/launch/s2'));
  });

  it('closes one after asking, takes it off the list and reads the table again', async () => {
    const { server } = start({}, [sessionRow()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Close Duncit mWeb on Pixel 9' }));
    expect(await screen.findByText('Close this session?')).toBeInTheDocument();
    const before = server.calls('TechSimulatorSessionsTable').length;
    await answerDialog('Close session');
    expect(await screen.findByText('Session closed.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorCloseSession')).toEqual([{ session_id: 's1' }]);
    await waitFor(() => expect(screen.getByText('No session is open')).toBeInTheDocument());
    await waitFor(() => expect(server.calls('TechSimulatorSessionsTable').length).toBeGreaterThan(before));
  });

  it('closes nothing when the person changes their mind', async () => {
    const { server } = start({}, [sessionRow()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Close Duncit mWeb on Pixel 9' }));
    await answerDialog('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(server.calls('TechSimulatorCloseSession')).toEqual([]);
  });

  it('keeps the session listed when the server refuses to close it', async () => {
    const { server } = start({ TechSimulatorCloseSession: refuse('This session has ended.') }, [sessionRow()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Close Duncit mWeb on Pixel 9' }));
    const before = server.calls('TechSimulatorSessionsTable').length;
    await answerDialog('Close session');
    expect(await screen.findByText('This session has ended.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Close Duncit mWeb on Pixel 9' })).toBeInTheDocument();
    expect(server.calls('TechSimulatorSessionsTable')).toHaveLength(before);
  });

  it('offers no closing to somebody who may not launch', async () => {
    start({ TechMySimulatorAccess: accessAnswer(['simulator.view']) }, [sessionRow()]);
    await screen.findByRole('link', { name: 'Open Duncit mWeb on Pixel 9' });
    expect(screen.queryByRole('button', { name: 'Close Duncit mWeb on Pixel 9' })).not.toBeInTheDocument();
  });

  it('shows why the list could not be read', async () => {
    start({ TechSimulatorLiveSessions: refuse('The sessions are not answering.') });
    expect(await screen.findByText('The sessions are not answering.')).toBeInTheDocument();
  });
});

describe('the table of all sessions', () => {
  const row = (id: string) => screen.findByTestId(`tech-simulator-sessions-row-${id}`);
  const openMenu = async (id: string) => fireEvent.click(within(await row(id)).getByTestId('row-actions-menu'));
  const ended = sessionRow({ id: 's3', live: false, status: 'CLOSED', mode: 'AI', auth_status: 'NONE', account_label: '', ended_at: '2026-12-01T09:30:00.000Z', environment: 'PRODUCTION' });

  it('asks for the newest first and names every value', async () => {
    const { server } = start({}, [sessionRow(), ended]);
    const closed = within(await row('s3'));
    expect(closed.getByText('Closed')).toBeInTheDocument();
    expect(closed.getByText('Production')).toBeInTheDocument();
    expect(closed.getByText('Not signed in')).toBeInTheDocument();
    expect(closed.getByText(formatDateTime('2026-12-01T09:30:00.000Z'))).toBeInTheDocument();
    expect(within(await row('s1')).getByText('—')).toBeInTheDocument();
    expect(server.calls('TechSimulatorSessionsTable')[0]).toEqual({ query: expect.objectContaining({ page: 1, sort_by: 'created_at', sort_dir: 'desc' }) });
  });

  it('opens a session from its row', async () => {
    start({}, [ended]);
    await openMenu('s3');
    expect(await screen.findByTestId('row-actions-menu-open')).toBeInTheDocument();
    expect(screen.queryByTestId('row-actions-menu-close')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('row-actions-menu-open'));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app-web-simulator/launch/s3'));
  });

  it('closes an open one from its row, and leaves it when the person does not agree', async () => {
    const { server } = start({}, [sessionRow()]);
    await openMenu('s1');
    fireEvent.click(await screen.findByTestId('row-actions-menu-close'));
    await answerDialog('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(server.calls('TechSimulatorCloseSession')).toEqual([]);
    const before = server.calls('TechSimulatorSessionsTable').length;
    await openMenu('s1');
    await act(async () => fireEvent.click(await screen.findByTestId('row-actions-menu-close')));
    await answerDialog('Close session');
    await waitFor(() => expect(server.calls('TechSimulatorCloseSession')).toEqual([{ session_id: 's1' }]));
    await waitFor(() => expect(server.calls('TechSimulatorSessionsTable').length).toBeGreaterThan(before));
  });
});
