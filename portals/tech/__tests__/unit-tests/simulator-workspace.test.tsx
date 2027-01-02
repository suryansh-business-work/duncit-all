import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { sockets } from '../mocks/simulator-socket.mock';

vi.mock('socket.io-client', async () => ({ io: (await import('../mocks/simulator-socket.mock')).sockets.io }));
const downloads = vi.hoisted(() => ({ file: vi.fn() }));
vi.mock('@duncit/utils', async (io) => ({ ...(await io<typeof import('@duncit/utils')>()), downloadBase64File: downloads.file }));
const crumbs = vi.hoisted(() => ({ set: vi.fn() }));
vi.mock('@duncit/shell', async (io) => ({ ...(await io<typeof import('@duncit/shell')>()), useSetBreadcrumbs: crumbs.set }));

import { clearToken, setToken } from '../../src/lib/session';
import WorkspacePage from '../../src/pages/app-web-simulator/launch/workspace';
import { rightsOf } from '../../src/pages/app-web-simulator/launch/workspace/rights';
import {
  ALL_PERMISSIONS,
  accessAnswer,
  account,
  answerDialog,
  fakeServer,
  liveInfo,
  pick,
  refuse,
  renderSimulator,
  workspaceSession,
  type Answer,
} from '../mocks/simulator.mock';

const PATH = '/app-web-simulator/launch/:id';
const stepsAnswer = (over: Record<string, unknown> = {}) => ({
  runSimulatorSteps: {
    __typename: 'SimulatorStepsOutcome',
    ok: true,
    results: [{ __typename: 'SimulatorStepResult', index: 0, action: 'BACK', ok: true, duration_ms: 12, code: '', message: '' }],
    session: liveInfo(),
    ...over,
  },
});

function start(session: Record<string, unknown> = {}, over: Record<string, Answer> = {}) {
  const server = fakeServer({
    TechMySimulatorAccess: accessAnswer(),
    TechSimulatorSession: { simulatorSession: workspaceSession(session) },
    TechSimulatorLiveState: { simulatorLiveState: liveInfo() },
    TechSimulatorLaunchAccounts: { simulatorAccounts: [account(), account({ id: 'acc2', label: 'Admin account', role_label: '', identifier_hint: '' })] },
    TechSimulatorRunSteps: stepsAnswer(),
    TechSimulatorSetNetwork: { setSimulatorNetwork: liveInfo() },
    TechSimulatorScreenshot: { simulatorScreenshot: { __typename: 'SimulatorPicture', data_url: 'data:image/jpeg;base64,QUJD' } },
    TechSimulatorSafeArea: { simulatorDevice: { __typename: 'SimulatorDevice', id: 'd1', safe_area_top: 40, safe_area_bottom: 20 } },
    TechSimulatorTakeOver: { humanTakeoverSimulator: workspaceSession({ ...session, control: 'HUMAN' }) },
    TechSimulatorGiveBack: { resumeSimulatorAutomation: workspaceSession({ ...session, control: 'AI' }) },
    TechSimulatorConfirmSignIn: { confirmSimulatorAuthentication: workspaceSession() },
    TechSimulatorSignIn: { authenticateSimulatorSession: workspaceSession({ ...session, auth_status: 'FAILED', auth_code: 'ROLE_MISMATCH' }) },
    TechSimulatorCloseSession: { closeSimulatorSession: { __typename: 'SimulatorSession', id: 's1', status: 'CLOSED', live: false, ended_at: '2026-12-01T10:00:00.000Z', close_reason: 'REQUESTED' } },
    ...over,
  });
  renderSimulator(<WorkspacePage />, server, { path: PATH, at: '/app-web-simulator/launch/s1' });
  return server;
}

const ready = () => screen.findByTestId('simulator-canvas');
/** The live connection is up, so a hand works. */
async function connected() {
  await ready();
  await act(async () => sockets.last.fire('connect'));
  return sockets.last;
}
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  setToken('token-1');
  sockets.io.mockClear();
  downloads.file.mockReset();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  HTMLCanvasElement.prototype.setPointerCapture = vi.fn();
});

afterEach(() => {
  clearToken();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the session’s facts', () => {
  it('say how it was opened, as whom, and where the browser is now', async () => {
    start();
    const facts = (await screen.findByText('Roles the application reports')).closest('.MuiCard-root') as HTMLElement;
    await waitFor(() => expect(facts).toHaveTextContent('https://staging.mweb.duncit.com/home'));
    for (const text of ['Open', 'Staging', 'Duncit mWeb', 'Pixel 9', '400 × 800', 'Chromium', 'Normal network', 'Manual', 'Host account', 'Signed in', 'HOST', 'Changes are allowed', 'Home', 'Meera Iyer']) {
      expect(facts).toHaveTextContent(text);
    }
    expect(crumbs.set).toHaveBeenLastCalledWith([
      { label: 'Launch Simulator', to: '/app-web-simulator/launch' },
      { label: 'Duncit mWeb on Pixel 9' },
    ]);
  });

  it('fall back to what the session last knew, and to dashes', async () => {
    start({ verified_roles: [], account_label: '', read_only: true, environment: 'PRODUCTION', auth_status: 'NONE' }, { TechSimulatorLiveState: { simulatorLiveState: null } });
    const facts = (await screen.findByText('Page title')).closest('.MuiCard-root') as HTMLElement;
    expect(facts).toHaveTextContent('https://staging.mweb.duncit.com/pods');
    expect(facts).toHaveTextContent('Guest, not signed in');
    expect(facts).toHaveTextContent('Read only');
    expect(screen.queryByText('Roles the application reports')).not.toBeInTheDocument();
  });

  it('shows dashes for a browser that is nowhere yet', async () => {
    start({ url: '', title: '' }, { TechSimulatorLiveState: { simulatorLiveState: null } });
    const facts = (await screen.findByText('Page title')).closest('.MuiCard-root') as HTMLElement;
    expect(within(facts).getAllByText('—')).toHaveLength(2);
  });

  it('counts how long an open session has been open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime('2026-12-01T09:01:05.000Z');
    start();
    expect(await screen.findByTestId('simulator-session-timer')).toHaveTextContent('1:05');
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(screen.getByTestId('simulator-session-timer').textContent).not.toBe('1:05');
    vi.useRealTimers();
  });

  it('is asked for again while the session is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const server = start();
    await ready();
    const before = server.calls('TechSimulatorSession').length;
    await act(async () => { await vi.advanceTimersByTimeAsync(7_000); });
    expect(server.calls('TechSimulatorSession').length).toBeGreaterThan(before);
    vi.useRealTimers();
  });

  it('shows why a session could not be read', async () => {
    start({}, { TechSimulatorSession: refuse('That session no longer exists.', 'NOT_FOUND') });
    expect(await screen.findByText('That session no longer exists.')).toBeInTheDocument();
    expect(crumbs.set).toHaveBeenLastCalledWith([expect.anything(), { label: 'Session' }]);
  });
});

describe('a session that has ended', () => {
  const ended = { live: false, status: 'CLOSED', close_reason: 'IDLE', ended_at: '2026-12-01T09:10:00.000Z' };

  it('opens no connection, explains itself and offers nothing to do', async () => {
    const server = start(ended);
    expect(await screen.findByText('This session has ended (IDLE). Nothing more can be done in it.')).toBeInTheDocument();
    expect(sockets.io).not.toHaveBeenCalled();
    expect(server.calls('TechSimulatorLiveState')).toEqual([]);
    expect(screen.getByTestId('simulator-session-timer')).toHaveTextContent('10:00');
    expect(screen.getByText('There is no picture: the session has ended.')).toBeInTheDocument();
    expect(screen.getAllByText('The session has ended.')).toHaveLength(2);
    for (const name of ['Back', 'Close session', 'Take over', 'Give back to AI', 'Sign in']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    for (const name of ['Save a screenshot', 'Type', 'Enter']) expect(button(name)).toBeDisabled();
    expect(screen.getByLabelText('Text')).toBeDisabled();
    expect(screen.queryByTestId('simulator-panel-steps')).not.toBeInTheDocument();
  });

  it.each([
    [{ ...ended, status: 'FAILED', error_message: 'The browser could not start' }, 'The browser could not start'],
    [{ ...ended, status: 'FAILED', close_reason: '' }, 'FAILED'],
  ])('gives the best reason it has (%#)', async (session, reason) => {
    start(session);
    expect(await screen.findByText(`This session has ended (${reason}). Nothing more can be done in it.`)).toBeInTheDocument();
  });
});

describe('the live picture', () => {
  const draw = () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 400, height: 800, close: vi.fn() }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
  };

  it('is named, says it is waiting, and shows itself with the first frame', async () => {
    draw();
    start();
    const socket = await connected();
    expect(screen.getByRole('application', { name: 'Live screen of Duncit mWeb on Pixel 9' })).toHaveAttribute('tabindex', '0');
    const waiting = 'Waiting for the picture. It is shown once the privacy guard answers for the page.';
    expect(screen.getByText(waiting)).toBeInTheDocument();
    await act(async () => socket.fire('simulator:frame', { session_id: 's1', frame: new ArrayBuffer(2) }));
    await waitFor(() => expect(screen.queryByText(waiting)).not.toBeInTheDocument());
    expect(screen.getByTestId('simulator-canvas')).toHaveStyle({ opacity: 1 });
  });

  it('is hidden again whenever the privacy guard does not answer', async () => {
    draw();
    start();
    const socket = await connected();
    expect(await screen.findByText('Privacy guard on')).toBeInTheDocument();
    await act(async () => socket.fire('simulator:frame', { session_id: 's1', frame: new ArrayBuffer(2) }));
    await waitFor(() => expect(screen.getByTestId('simulator-canvas')).toHaveStyle({ opacity: 1 }));
    await act(async () => socket.fire('simulator:events', { session_id: 's1', events: [], info: liveInfo({ guard_ok: false }) }));
    expect(screen.getByTestId('simulator-canvas')).toHaveStyle({ opacity: 0 });
    expect(screen.getByText('Waiting for the privacy guard')).toBeInTheDocument();
  });

  it('takes the person’s hand once it is live, and types for them without it', async () => {
    start();
    const socket = await connected();
    expect(await screen.findByText('Live')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('simulator-canvas'), { key: 'h' });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'Pottery' } });
    fireEvent.click(button('Type'));
    await waitFor(() => expect(socket.inputs()).toContainEqual({ kind: 'TEXT', text: 'Pottery' }));
    expect(screen.getByLabelText('Text')).toHaveValue('');
    fireEvent.click(button('Tab'));
    await waitFor(() => expect(socket.inputs()).toContainEqual({ kind: 'KEY', action: 'up', key: 'Tab' }));
    expect(socket.inputs()[0]).toEqual({ kind: 'TEXT', text: 'h' });
  });

  it('types nothing that is empty or too long', async () => {
    start();
    const socket = await connected();
    fireEvent.click(button('Type'));
    expect(await screen.findByText('Write something to type.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'a'.repeat(2_001) } });
    expect(await screen.findByText('Keep the text within 2,000 characters.')).toBeInTheDocument();
    expect(socket.inputs()).toEqual([]);
  });

  it.each([
    ['AI_CONTROL', 'That was not done: AI has control of the session.'],
    ['FORBIDDEN', 'That was not done: you may not use this session.'],
    ['NOT_FOUND', 'That was not done: the session is not open any more.'],
    ['FAILED', 'That was not done. Try again.'],
  ])('says why a hand’s work was refused with %s', async (code, expected) => {
    start();
    const socket = await connected();
    socket.inputAnswer = { ok: false, code };
    fireEvent.click(button('Enter'));
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });

  it('offers to connect again when the picture stops, and is live once it has', async () => {
    start();
    const socket = await connected();
    await act(async () => socket.fire('simulator:ended'));
    expect(screen.getByText('Picture stopped')).toBeInTheDocument();
    expect(screen.getByText('The browser can be used once the live connection is back.')).toBeInTheDocument();
    expect(button('Enter')).toBeDisabled();
    fireEvent.click(button('Connect again'));
    expect(await screen.findByText('Live')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect again' })).not.toBeInTheDocument();
    expect(button('Enter')).toBeEnabled();
  });

  it('says when somebody may not watch it', async () => {
    start();
    await ready();
    sockets.last.watchAnswer = { ok: false, code: 'FORBIDDEN' };
    await act(async () => sockets.last.fire('connect'));
    expect(screen.getByText('Not allowed to watch')).toBeInTheDocument();
  });

  it('is drawn in the size, frame and safe areas chosen here', async () => {
    const server = start();
    await ready();
    const frame = screen.getByTestId('simulator-frame');
    expect(frame).toHaveAttribute('data-framed', 'true');
    expect(getComputedStyle(frame).outline).toContain('8px');
    await pick('Zoom', '50%');
    expect(frame).toHaveStyle({ width: '200px' });
    fireEvent.click(screen.getByRole('switch', { name: 'Device frame' }));
    expect(frame).toHaveAttribute('data-framed', 'false');
    expect(getComputedStyle(frame).outline).not.toContain('8px');
    await pick('Zoom', 'Fit');
    expect(frame).not.toHaveStyle({ width: '200px' });
    expect(server.calls('TechSimulatorSafeArea')).toEqual([]);
    fireEvent.click(screen.getByRole('switch', { name: 'Safe areas' }));
    expect(await screen.findByTestId('simulator-safe-top')).toHaveStyle({ height: '5%' });
    expect(screen.getByTestId('simulator-safe-bottom')).toHaveStyle({ height: '2.5%' });
  });

  it('draws no frame around a device that has none', async () => {
    start({ frame: 'NONE' });
    await ready();
    expect(getComputedStyle(screen.getByTestId('simulator-frame')).outline).not.toContain('8px');
  });

  it('fills the screen when asked, and says so when the browser refuses', async () => {
    start();
    await ready();
    const request = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
    vi.spyOn(logs.portal.tech, 'warn').mockImplementation(() => undefined);
    Object.assign(screen.getByTestId('simulator-stage'), { requestFullscreen: request });
    fireEvent.click(button('Full screen'));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('This browser did not allow full screen.')).not.toBeInTheDocument();
    await waitFor(() => expect(button('Full screen')).toBeEnabled());
    fireEvent.click(button('Full screen'));
    expect(await screen.findByText('This browser did not allow full screen.')).toBeInTheDocument();
  });
});

describe('driving the browser', () => {
  it('goes back, forward, reloads, turns and goes to a path, each as a step', async () => {
    const server = start({}, { TechSimulatorRunSteps: stepsAnswer({ session: liveInfo({ width: 800, height: 400, title: 'Turned' }) }) });
    await ready();
    for (const name of ['Back', 'Forward', 'Reload', 'Turn the device']) {
      await waitFor(() => expect(button(name)).toBeEnabled());
      fireEvent.click(button(name));
      await waitFor(() => expect(button(name)).toBeEnabled());
    }
    expect(screen.getByText('A place inside the application that is open, such as /pods.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Path'), { target: { value: '/pods' } });
    await waitFor(() => expect(button('Go')).toBeEnabled());
    fireEvent.click(button('Go'));
    await waitFor(() => expect(server.calls('TechSimulatorRunSteps').map(({ steps }) => steps)).toEqual([
      [{ action: 'BACK' }],
      [{ action: 'FORWARD' }],
      [{ action: 'RELOAD' }],
      [{ action: 'ROTATE' }],
      [{ action: 'NAVIGATE', url: '/pods' }],
    ]));
    // The page has the size the device was turned to.
    expect(await screen.findByText('800 × 400')).toBeInTheDocument();
    expect(screen.getByText('Turned')).toBeInTheDocument();
  });

  it('refuses a path that is not one, before asking anybody', async () => {
    const server = start();
    await ready();
    fireEvent.click(button('Go'));
    expect(await screen.findByText('Write a path.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Path'), { target: { value: 'https://elsewhere.example' } });
    expect(await screen.findByText('Start with / and leave out spaces.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorRunSteps')).toEqual([]);
  });

  it.each([
    [{ code: 'BLOCKED_NAVIGATION', message: 'That address is not on an allowed host' }, 'Step 1 did not work: That address is not on an allowed host'],
    [{ code: 'TIMEOUT', message: '' }, 'Step 1 did not work: TIMEOUT'],
  ])('says which step failed and why (%#)', async (result, expected) => {
    start({}, { TechSimulatorRunSteps: stepsAnswer({ ok: false, results: [{ __typename: 'SimulatorStepResult', index: 0, action: 'BACK', ok: false, duration_ms: 1, ...result }] }) });
    await ready();
    fireEvent.click(button('Back'));
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });

  it('shows the server’s reason when it takes no step at all', async () => {
    start({}, { TechSimulatorRunSteps: refuse('AI has control. Take over first.') });
    await ready();
    fireEvent.click(button('Back'));
    expect(await screen.findByText('AI has control. Take over first.')).toBeInTheDocument();
  });

  it('is not offered to somebody who may not run automation', async () => {
    start({}, { TechMySimulatorAccess: accessAnswer(ALL_PERMISSIONS.filter((permission) => permission !== 'simulator.automation.execute')) });
    await connected();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('simulator-panel-scenario')).not.toBeInTheDocument();
    expect(button('Enter')).toBeEnabled();
  });

  it('changes the network and reads the session again', async () => {
    const server = start();
    await ready();
    server.answers.TechSimulatorSession = { simulatorSession: workspaceSession({ network_profile: 'SLOW_3G' }) };
    await pick('Network', 'Slow 3G');
    expect(await screen.findByText('Network changed.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorSetNetwork')).toEqual([{ session_id: 's1', profile: 'SLOW_3G' }]);
    expect(screen.getByRole('combobox', { name: 'Network' })).toHaveTextContent('Slow 3G');
  });

  it('saves a picture of the page as a file', async () => {
    start();
    await ready();
    fireEvent.click(button('Save a screenshot'));
    await waitFor(() => expect(downloads.file).toHaveBeenCalledWith('QUJD', 'mweb-s1.jpg', 'image/jpeg'));
  });

  it('shows why there is no picture', async () => {
    start({}, { TechSimulatorScreenshot: refuse('The privacy guard is not ready on this page yet') });
    await ready();
    fireEvent.click(button('Save a screenshot'));
    expect(await screen.findByText('The privacy guard is not ready on this page yet')).toBeInTheDocument();
    expect(downloads.file).not.toHaveBeenCalled();
  });

  it('closes the session after asking, and the page says it has ended', async () => {
    const server = start();
    await ready();
    fireEvent.click(button('Close session'));
    await answerDialog('Close session');
    expect(await screen.findByText('This session has ended (REQUESTED). Nothing more can be done in it.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorCloseSession')).toEqual([{ session_id: 's1' }]);
    expect(sockets.last.disconnect).toHaveBeenCalled();
  });
});

describe('who has control', () => {
  it('lets a person take a session from AI', async () => {
    const server = start({ mode: 'HYBRID', control: 'AI' });
    await connected();
    expect(screen.getByTestId('simulator-control')).toHaveTextContent('AI has control.');
    expect(screen.getByText('AI has control. Take over to use the browser yourself.')).toBeInTheDocument();
    expect(button('Enter')).toBeDisabled();
    fireEvent.click(button('Take over'));
    expect(await screen.findByText('You have control.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorTakeOver')).toEqual([{ session_id: 's1' }]);
    expect(screen.getByTestId('simulator-control')).toHaveTextContent('A person has control.');
    expect(button('Enter')).toBeEnabled();
  });

  it('lets them give it back', async () => {
    const server = start({ mode: 'HYBRID' });
    await ready();
    fireEvent.click(button('Give back to AI'));
    expect(await screen.findByText('AI has control again.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorGiveBack')).toEqual([{ session_id: 's1' }]);
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
  });

  it('keeps control where it was when the server refuses', async () => {
    start({ mode: 'HYBRID', control: 'AI' }, { TechSimulatorTakeOver: refuse('This session has ended.') });
    await ready();
    fireEvent.click(button('Take over'));
    expect(await screen.findByText('This session has ended.')).toBeInTheDocument();
    expect(screen.getByTestId('simulator-control')).toHaveTextContent('AI has control.');
  });

  it('has nothing to give AI in a manual session', async () => {
    start();
    await ready();
    expect(screen.queryByRole('button', { name: 'Give back to AI' })).not.toBeInTheDocument();
  });
});

describe('signing in', () => {
  const waiting = { status: 'AUTHENTICATION_REQUIRED', auth_status: 'AUTHENTICATION_REQUIRED', auth_code: 'OTP' };

  it('asks the person to finish what only they can, then asks the application', async () => {
    const server = start(waiting);
    await ready();
    fireEvent.click(button('I have signed in'));
    expect(await screen.findByText('Signed in.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorConfirmSignIn')).toEqual([{ session_id: 's1' }]);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'I have signed in' })).not.toBeInTheDocument());
  });

  it('says it is not finished while the application says nobody is signed in', async () => {
    start(waiting, { TechSimulatorConfirmSignIn: { confirmSimulatorAuthentication: workspaceSession({ ...waiting, auth_code: 'VERIFICATION_PENDING' }) } });
    await ready();
    fireEvent.click(button('I have signed in'));
    expect(await screen.findByText('Not signed in yet (VERIFICATION_PENDING).')).toBeInTheDocument();
    expect(button('I have signed in')).toBeInTheDocument();
  });

  it('uses another account, and shows how that went', async () => {
    const server = start({ auth_status: 'NONE', account_label: '' });
    await ready();
    await screen.findByRole('form', { name: 'Sign in with another account' });
    fireEvent.click(button('Sign in'));
    expect(await screen.findByText('Choose an account.')).toBeInTheDocument();
    await pick('Another account', 'Admin account');
    fireEvent.click(button('Sign in'));
    expect(await screen.findByText('Not signed in yet (ROLE_MISMATCH).')).toBeInTheDocument();
    expect(server.calls('TechSimulatorSignIn')).toEqual([{ session_id: 's1', account_id: 'acc2' }]);
    expect(screen.getByText('The sign-in did not work (ROLE_MISMATCH).')).toBeInTheDocument();
  });

  it('shows the server’s refusal', async () => {
    start(waiting, { TechSimulatorConfirmSignIn: refuse('This account has expired.', 'FORBIDDEN') });
    await ready();
    fireEvent.click(button('I have signed in'));
    expect(await screen.findByText('This account has expired.')).toBeInTheDocument();
  });

  it('says when there is no account to use', async () => {
    start({ auth_status: 'NONE' }, { TechSimulatorLaunchAccounts: { simulatorAccounts: [] } });
    expect(await screen.findByText('There is no other saved account you may use here.')).toBeInTheDocument();
  });

  it('is not offered once signed in', async () => {
    start();
    await ready();
    expect(screen.queryByText('Another account')).not.toBeInTheDocument();
  });
});

describe('rightsOf', () => {
  const can = (permission: string) => ALL_PERMISSIONS.includes(permission);
  const rights = (session: Record<string, unknown> = {}, person = { userId: 'me', can }, connection: 'LIVE' | 'OFFLINE' = 'LIVE') => rightsOf(workspaceSession(session) as never, person, connection);

  it('gives the owner everything their permissions allow', () => {
    expect(rights({ mode: 'HYBRID', auth_status: 'NONE' })).toEqual({
      mine: true, blocked: '', steps: true, interact: true, screenshot: true, close: true, takeOver: false, giveBack: true, signIn: true, record: true,
    });
  });

  it('lets somebody who runs the simulator watch, picture and close another’s session, and nothing more', () => {
    expect(rights({ auth_status: 'NONE' }, { userId: 'admin', can })).toEqual({
      mine: false, blocked: 'simulator.workspace.blocked.notYours', steps: false, interact: false, screenshot: true, close: true, takeOver: false, giveBack: false, signIn: false, record: false,
    });
  });

  it('explains every way a hand can be stopped, the most final first', () => {
    const mayOnlyWatch = { userId: 'me', can: (permission: string) => permission === 'simulator.view' };
    expect(rights({ live: false }).blocked).toBe('simulator.workspace.blocked.ended');
    expect(rights({}, mayOnlyWatch).blocked).toBe('simulator.workspace.blocked.noPermission');
    expect(rights({ control: 'AI' }).blocked).toBe('simulator.workspace.blocked.ai');
    expect(rights({}, { userId: 'me', can }, 'OFFLINE').blocked).toBe('simulator.workspace.blocked.notConnected');
  });

  it('takes steps and giving back away while AI has control', () => {
    expect(rights({ mode: 'HYBRID', control: 'AI' })).toMatchObject({ steps: false, giveBack: false, takeOver: true });
  });
});
