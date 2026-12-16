import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { CallSessionProvider, useCallWindow, type CallLead } from '@/components/call-window';
import { CONTROL_CRM_CALL, CRM_CALL_SETUP, MY_ACTIVE_CRM_CALL, RECONCILE_CRM_CALL, START_CRM_PORTAL_CALL, type CallSetup } from '@/api/call.gql';
import { CRM_IN_APP_CALLING, CRM_VOIP_TOKEN, REPORT_CRM_VOIP_STATUS, START_CRM_IN_APP_CALL } from '@/api/voip.gql';
import { createVobizClient } from '@/lib/vobizClient';
import { CRM_CALL_EVENT, getCallSocket } from '@/lib/callSocket';
import { clearToken, setToken } from '@/lib/session';
import { renderWithApollo } from '../helpers/renderWithApollo';
import type { FakeSocket } from './fakeSocket';
import { carrier, carrierSetup } from './carrierFixtures';
import { createFakeVobiz, type FakeVobiz } from './fakeVobiz';

const created = vi.hoisted(() => ({ sockets: [] as FakeSocket[] }));

vi.mock('socket.io-client', async () => {
  const { createFakeSocket } = await import('./fakeSocket');
  return {
    io: vi.fn((_origin: string, options: { auth?: { token?: string } }) => {
      const socket = createFakeSocket(options);
      created.sockets.push(socket);
      return socket;
    }),
  };
});
vi.mock('@wavesurfer/react', () => ({ useWavesurfer: () => ({ wavesurfer: null }) }));
vi.mock('@/lib/vobizClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/vobizClient')>()),
  createVobizClient: vi.fn(),
}));

const lead: CallLead = { to: '9812345678', entityType: 'CREATOR_LEAD', entityId: 'creator-1', displayName: 'Asha Rao', contactName: 'Asha Rao' };
const base = { entity_type: 'CREATOR_LEAD', id: 'creator-1', contact_number: '9812345678', contact_name: 'Asha Rao', provider: 'VOBIZ' };
const placed = { ok: true, message: 'Calling', code: null, log_id: 'log-1', external_id: null };

/** Vobiz is the default carrier, so the agent can talk from the browser. */
const vobizFirst = (over: Partial<CallSetup> = {}) => carrierSetup({ provider: 'VOBIZ', from_number: '+918000000001', ...over });

const mocks = (inApp: boolean | Error, setup: CallSetup, extra: MockedResponse[]): MockedResponse[] => [
  { request: { query: MY_ACTIVE_CRM_CALL }, result: { data: { myActiveCrmCall: null } } },
  inApp instanceof Error
    ? { request: { query: CRM_IN_APP_CALLING }, error: inApp }
    : { request: { query: CRM_IN_APP_CALLING }, result: { data: { crmCallSetup: { in_app_available: inApp } } } },
  { request: { query: CRM_CALL_SETUP }, result: { data: { crmCallSetup: setup } }, maxUsageCount: 20 },
  {
    request: { query: CRM_VOIP_TOKEN },
    result: { data: { crmVoipToken: { ok: true, message: 'Ready', code: null, token: 'jwt-1', expires_at: null } } },
    maxUsageCount: 5,
  },
  { request: { query: REPORT_CRM_VOIP_STATUS, variables: () => true }, result: { data: { reportCrmVoipStatus: true } }, maxUsageCount: 50 },
  {
    request: { query: RECONCILE_CRM_CALL, variables: { log_id: 'log-1' } },
    result: { data: { reconcileCrmCall: { ok: true, message: 'Synced', log_id: 'log-1', status: null } } },
    maxUsageCount: 20,
  },
  ...extra,
];
const inAppStart: MockedResponse = {
  request: { query: START_CRM_IN_APP_CALL, variables: { ...base, talk_from: 'IN_APP' } },
  result: { data: { startCrmPortalCall: placed } },
};
const phoneStart: MockedResponse = {
  request: { query: START_CRM_PORTAL_CALL, variables: base },
  result: { data: { startCrmPortalCall: { ...placed, log_id: 'log-2', external_id: 'V2' } } },
};
const control = (action: string, result: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: CONTROL_CRM_CALL, variables: { log_id: 'log-1', action } },
  result: { data: { controlCrmCall: { ok: true, message: 'Updated', log_id: 'log-1', status: 'IN_PROGRESS', muted: false, on_hold: false, ...result } } },
});

function Opener() {
  const calls = useCallWindow();
  return (
    <button type="button" onClick={() => calls?.openCall(lead)}>
      open
    </button>
  );
}

let fake: FakeVobiz;

const open = async (inApp: boolean | Error, setup: CallSetup, extra: MockedResponse[] = []) => {
  renderWithApollo(
    <CallSessionProvider>
      <Opener />
    </CallSessionProvider>,
    mocks(inApp, setup, extra)
  );
  fireEvent.click(screen.getByRole('button', { name: 'open' }));
  return screen.findByRole('dialog', { name: 'Call · Asha Rao' });
};

/** Opens the window with the browser signed in to calling. */
const openReady = async (extra: MockedResponse[] = []) => {
  const win = await open(true, vobizFirst(), extra);
  await waitFor(() => expect(fake.client.loginWithAccessTokenGenerator).toHaveBeenCalled());
  act(() => fake.emit('onLogin'));
  return win;
};

const startCall = async (win: HTMLElement) => {
  const start = within(win).getByRole('button', { name: 'Start Call' });
  await waitFor(() => expect(start).toBeEnabled());
  fireEvent.click(start);
  await within(win).findByText('Connecting…');
};

const push = (payload: Record<string, unknown>) => act(() => (created.sockets.at(-1) as FakeSocket).push(CRM_CALL_EVENT, payload));

beforeEach(() => {
  setToken('fixture-agent');
  fake = createFakeVobiz();
  vi.mocked(createVobizClient).mockResolvedValue(fake.client);
  vi.stubGlobal('navigator', { ...globalThis.navigator, mediaDevices: undefined });
});
afterEach(() => {
  cleanup();
  clearToken();
  getCallSocket();
  created.sockets.length = 0;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('call window — talking from this browser', () => {
  it('picks the browser by default on Vobiz: no agent phone, and Start Call waits until the browser is signed in', async () => {
    const win = await open(true, vobizFirst(), [inAppStart]);

    const picker = await within(win).findByTestId('talk-from');
    expect(within(picker).getByRole('button', { name: 'This browser' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(win).getByText(/You talk right here, through your headphones or microphone/)).toBeInTheDocument();
    expect(within(win).queryByText('Your phone')).not.toBeInTheDocument();
    expect(await within(win).findByText('Getting ready to call…')).toBeInTheDocument();
    expect(within(win).getByRole('button', { name: 'Start Call' })).toBeDisabled();

    act(() => fake.emit('onLogin'));
    expect(within(win).getByText('Ready to call')).toBeInTheDocument();
    await startCall(win);

    // The server logged the call; the browser places it with the log id, and only the contact rings.
    expect(fake.client.call).toHaveBeenCalledWith('9812345678', { 'X-VH-LogId': 'log-1' });
  });

  it('rings the agent’s phone as before when they pick My phone', async () => {
    const win = await openReady([phoneStart]);
    fireEvent.click(within(win).getByRole('button', { name: 'My phone' }));

    expect(within(win).getByText('Your phone')).toBeInTheDocument();
    expect(within(win).getByText(/Duncit rings your phone first/)).toBeInTheDocument();
    await startCall(win);
    expect(fake.client.call).not.toHaveBeenCalled();
  });

  it('offers no browser on Twilio, nor on a server without in-app calling', async () => {
    const twilio = await open(true, vobizFirst({ provider: 'TWILIO', from_number: '+14155550100' }));
    await within(twilio).findByRole('button', { name: 'Start Call' });
    expect(within(twilio).queryByTestId('talk-from')).not.toBeInTheDocument();
    cleanup();

    const older = await open(new Error('Cannot query field "in_app_available"'), vobizFirst());
    await within(older).findByRole('button', { name: 'Start Call' });
    expect(within(older).queryByTestId('talk-from')).not.toBeInTheDocument();
    expect(within(older).getByText('Your phone')).toBeInTheDocument();
    // Only the first window (a server that offers in-app calling) signed the browser in.
    expect(createVobizClient).toHaveBeenCalledTimes(1);
  });

  it('explains a failed sign-in and offers Try again and the agent’s phone', async () => {
    const win = await open(true, vobizFirst());
    await waitFor(() => expect(fake.client.loginWithAccessTokenGenerator).toHaveBeenCalled());
    act(() => fake.emit('onLoginFailed', 'INVALID_ACCESS_TOKEN'));

    const alert = within(win).getByTestId('voip-error');
    expect(alert).toHaveTextContent('Could not sign in to calling.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(createVobizClient).toHaveBeenCalledTimes(2));

    act(() => fake.emit('onLoginFailed', 'INVALID_ACCESS_TOKEN'));
    fireEvent.click(within(win).getByRole('button', { name: 'Talk from my phone instead' }));
    expect(within(win).getByRole('button', { name: 'My phone' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(win).getByText('Your phone')).toBeInTheDocument();
  });

  it('switches the microphone and speaker the call uses', async () => {
    const devices = [
      { kind: 'audioinput', deviceId: 'mic-1', label: 'Headset mic', groupId: 'g' },
      { kind: 'audiooutput', deviceId: 'spk-1', label: 'Headset', groupId: 'g' },
    ];
    vi.stubGlobal('navigator', {
      ...globalThis.navigator,
      mediaDevices: { enumerateDevices: async () => devices, addEventListener: vi.fn(), removeEventListener: vi.fn() },
    });
    const win = await openReady();

    fireEvent.mouseDown(await within(win).findByRole('combobox', { name: 'Microphone' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Headset mic' }));
    expect(fake.client.audio.microphoneDevices.set).toHaveBeenCalledWith('mic-1');
    fireEvent.mouseDown(within(win).getByRole('combobox', { name: 'Speaker' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Headset' }));
    expect(fake.client.audio.speakerDevices.set).toHaveBeenCalledWith('spk-1');
  });
});

describe('call window — during a browser call', () => {
  it('mutes the browser’s microphone, offers no hold, and hangs up on End', async () => {
    const win = await openReady([inAppStart, control('MUTE', { muted: true }), control('END', { status: 'COMPLETED' })]);
    await startCall(win);
    push({ log_id: 'log-1', status: 'IN_PROGRESS', answered_at: new Date().toISOString() });

    expect(within(win).queryByRole('button', { name: 'Hold' })).not.toBeInTheDocument();
    expect(within(win).getByText('Hold is not available when you talk from here.')).toBeInTheDocument();
    fireEvent.click(within(win).getByRole('button', { name: 'Mute' }));
    expect(fake.client.mute).toHaveBeenCalled();
    expect(await within(win).findByRole('button', { name: 'Unmute' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(within(win).getByRole('button', { name: 'End call' }));
    expect(fake.client.hangup).toHaveBeenCalled();
  });

  it('keeps Mute in the minimized window', async () => {
    const win = await openReady([inAppStart, control('UNMUTE')]);
    await startCall(win);
    push({ log_id: 'log-1', status: 'IN_PROGRESS', muted: true });
    fireEvent.click(screen.getByRole('button', { name: 'Minimize' }));

    const bar = await screen.findByTestId('call-window-minimized');
    fireEvent.click(within(bar).getByRole('button', { name: 'Unmute' }));
    expect(fake.client.unmute).toHaveBeenCalled();
  });

  it('cancels a call the browser could not place, and calls the agent’s phone instead on request', async () => {
    const cancel = control('END', { status: 'FAILED', message: 'Call cancelled' });
    const win = await openReady([inAppStart, cancel, phoneStart]);
    await startCall(win);

    act(() => fake.emit('onMediaPermission', { status: 'failure', error: 'NotAllowedError' }));
    const alert = await within(win).findByTestId('voip-error');
    expect(alert).toHaveTextContent('Microphone access is blocked.');
    // The logged call is cancelled rather than left "Connecting".
    await waitFor(() => expect(within(win).queryByRole('button', { name: 'Start Call' })).not.toBeInTheDocument());

    fireEvent.click(within(alert).getByRole('button', { name: 'Talk from my phone instead' }));
    await waitFor(() => expect(fake.client.call).toHaveBeenCalledTimes(1));
    expect(await within(win).findByText('Connecting…')).toBeInTheDocument();
  });

  it('names a call the contact did not take, without offering the phone', async () => {
    const win = await openReady([inAppStart]);
    await startCall(win);
    push({ log_id: 'log-1', status: 'RINGING', call_phase: 'LEAD_RINGING' });
    act(() => fake.emit('onCallFailed', 'Busy'));

    const alert = await within(win).findByTestId('voip-error');
    expect(alert).toHaveTextContent('The contact is busy.');
    expect(within(alert).queryByRole('button')).not.toBeInTheDocument();
  });
});
