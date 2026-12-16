import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { PermissionsAndroid, Platform } from 'react-native';

import { IDLE_CALL, type CallLead } from '@/features/calls/callLine';
import { useCallStore } from '@/features/calls/callStore';
import { useVoipStore } from '@/features/calls/voip/voipStore';
import * as docs from '@/graphql/call';
import * as voip from '@/graphql/voip';
import { gqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithTheme } from '@/test-utils';
import { CallScreen } from '../call/CallScreen';
import { MinimizedCallBar } from '../call/MinimizedCallBar';
import { VoipBridge } from '../call/VoipBridge';
import { TalkFromPicker } from '../call/voip/TalkFromPicker';

const mockNative = {
  on: false,
  phone: {
    startVoipCall: jest.fn(() => true),
    stopVoipCall: jest.fn(),
    setSpeaker: jest.fn(() => true),
  },
};
jest.mock('crm-telephony', () => ({
  get CrmTelephony() {
    return mockNative.on ? mockNative.phone : null;
  },
}));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/dialer', () => ({ dialNumber: jest.fn() }));
jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: { isReady: jest.fn(() => true), navigate: jest.fn() },
}));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
const mockParams = {
  kind: 'VENUE_LEAD',
  id: 'v1',
  to: '9811000001',
  leadName: 'Smash Arena',
  contactName: 'Rohit',
};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** Talking from the app on a Vobiz call (in-app calling): only the contact's phone rings. */

const { __injected: injected } = jest.requireMock('react-native-webview') as {
  __injected: jest.Mock;
};
const request = gqlRequest as jest.Mock;
const HIDDEN = { includeHiddenElements: true };
const LEAD: CallLead = {
  to: '9811000001',
  kind: 'VENUE_LEAD',
  leadId: 'v1',
  leadName: 'Smash Arena',
  contactName: 'Rohit',
};

const carrier = (provider: 'TWILIO' | 'VOBIZ') => ({
  provider,
  configured: true,
  missing: [],
  from_number: provider === 'TWILIO' ? '+15550100' : '+917965862957',
  recording_enabled: true,
  live_transcription: true,
  supports_hold: provider === 'TWILIO',
  realtime_ai: false,
});
const SETUP = {
  configured: true,
  missing: [],
  from_number: '+917965862957',
  agent_number: '+919811000009',
  agent_source: 'PROFILE',
  recording_enabled: true,
  live_transcription: true,
  can_configure: false,
  provider: 'VOBIZ',
  providers: [carrier('VOBIZ')],
};

type Handler = (vars: Record<string, unknown>) => unknown;
let setup: object = SETUP;
let status = 'RINGING';
const placed = { startCrmPortalCall: { ok: true, message: '', code: null, log_id: 'log1' } };
const serve = (over: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = over.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppCallSetupDocument) return { crmCallSetup: setup };
    if (doc === docs.CrmAppActiveCallDocument) return { myActiveCrmCall: null };
    if (doc === docs.CrmAppStartCallDocument || doc === voip.CrmAppStartInAppCallDocument)
      return placed;
    if (doc === docs.CrmAppReconcileCallDocument) return { reconcileCrmCall: { ok: true, status } };
    if (doc === docs.CrmAppControlCallDocument)
      return {
        controlCrmCall: {
          ok: true,
          message: '',
          status,
          muted: vars.action === 'MUTE',
          on_hold: false,
        },
      };
    if (doc === voip.CrmAppInAppCallingDocument)
      return { crmCallSetup: { in_app_available: true } };
    if (doc === voip.CrmAppVoipTokenDocument)
      return {
        crmVoipToken: { ok: true, message: '', code: null, token: 'jwt-1', expires_at: null },
      };
    if (doc === voip.CrmAppReportVoipStatusDocument) return { reportCrmVoipStatus: true };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const commands = () =>
  injected.mock.calls.map(([script]: [string]) =>
    JSON.parse(script.slice(script.indexOf('(', 25) + 1, script.lastIndexOf(')'))),
  );
const post = (event: object) =>
  act(async () =>
    fireEvent(screen.getByTestId('voip-bridge', HIDDEN), 'message', {
      nativeEvent: { data: JSON.stringify(event) },
    }),
  );

/** The call screen with the calling page beside it, signed in to calling. */
const open = async (state: 'ready' | 'registering' = 'ready') => {
  renderWithTheme(
    <>
      <VoipBridge />
      <CallScreen />
    </>,
  );
  await screen.findByTestId('voip-bridge', HIDDEN);
  await post({ type: 'state', state });
  await screen.findByTestId('call-start');
};
const pressStart = async () => {
  const start = screen.getByTestId('call-start');
  await waitFor(() => expect(start).not.toBeDisabled());
  await act(async () => fireEvent.press(start));
};
const connected = () =>
  act(() => useCallStore.setState({ status: 'IN_PROGRESS', phase: 'CONNECTED' }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  mockNative.on = false;
  setup = SETUP;
  status = 'RINGING';
  act(() => useCallStore.getState().stop());
  useVoipStore.getState().reset();
  useAuthStore.setState({ status: 'signedIn' });
  serve();
});

describe('Talking from the app', () => {
  it('is the default on a Vobiz call: no agent phone, and the app dials the logged call', async () => {
    await open();
    expect(screen.getByTestId('talk-from-IN_APP')).toBeChecked();
    expect(screen.getByTestId('talk-from-PHONE')).not.toBeChecked();
    expect(screen.getByText('Ready to call')).toBeOnTheScreen();
    expect(screen.getByText(/You talk right here/)).toBeOnTheScreen();
    expect(screen.queryByText('Your phone')).toBeNull();

    await pressStart();
    expect(callsTo(voip.CrmAppStartInAppCallDocument)[0]?.[1]).toEqual({
      entity_type: 'VENUE_LEAD',
      id: 'v1',
      contact_number: '9811000001',
      contact_name: 'Rohit',
      provider: 'VOBIZ',
      talk_from: 'IN_APP',
    });
    expect(callsTo(docs.CrmAppStartCallDocument)).toHaveLength(0);
    expect(commands()).toContainEqual({ type: 'call', logId: 'log1', to: '9811000001' });

    // No hold from here, but the app mutes its own microphone.
    await connected();
    expect(screen.queryByTestId('call-hold')).toBeNull();
    expect(screen.getByText('Hold is not available when you talk from here.')).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('call-mute')));
    expect(commands()).toContainEqual({ type: 'mute', on: true });
    expect(callsTo(docs.CrmAppControlCallDocument)[0]?.[1]).toEqual({
      log_id: 'log1',
      action: 'MUTE',
    });
    await act(async () => fireEvent.press(screen.getByTestId('call-mute')));
    expect(commands()).toContainEqual({ type: 'mute', on: false });

    // A dropped line during the call is the carrier's to report; the call is not cancelled here.
    await post({ type: 'error', error: 'NETWORK' });
    expect(screen.queryByTestId('voip-error')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('call-end')));
    expect(commands()).toContainEqual({ type: 'hangup' });
    expect(callsTo(docs.CrmAppControlCallDocument).at(-1)?.[1]).toEqual({
      log_id: 'log1',
      action: 'END',
    });
  });

  it('waits until the app is signed in to calling', async () => {
    await open('registering');
    expect(screen.getByText('Getting ready to call…')).toBeOnTheScreen();
    expect(screen.getByTestId('call-start')).toBeDisabled();
  });

  it('rings the agent’s phone, as before, when they pick My phone', async () => {
    await open();
    await act(async () => fireEvent.press(screen.getByTestId('talk-from-PHONE')));
    expect(screen.getByText('Your phone')).toBeOnTheScreen();
    expect(screen.queryByTestId('voip-status')).toBeNull();
    await pressStart();
    expect(callsTo(docs.CrmAppStartCallDocument)[0]?.[1]).toMatchObject({ provider: 'VOBIZ' });
    expect(callsTo(voip.CrmAppStartInAppCallDocument)).toHaveLength(0);
    // The app's calling has nothing to do with a phone call: an error there cancels nothing.
    await post({ type: 'error', error: 'NETWORK' });
    expect(callsTo(docs.CrmAppControlCallDocument)).toHaveLength(0);
  });

  it('is offered on Vobiz only', async () => {
    setup = { ...SETUP, provider: 'TWILIO', providers: [carrier('TWILIO'), carrier('VOBIZ')] };
    await open();
    expect(screen.queryByTestId('talk-from')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('call-provider-VOBIZ')));
    expect(screen.getByTestId('talk-from')).toBeOnTheScreen();
  });

  it('asks Android for the microphone first, and offers the phone when it is refused', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const ask = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('denied');
    await open();
    await pressStart();
    expect(ask).toHaveBeenCalledWith(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    expect(callsTo(voip.CrmAppStartInAppCallDocument)).toHaveLength(0);
    expect(screen.getByText(/Microphone access is blocked/)).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('voip-use-phone')));
    expect(screen.getByText('Your phone')).toBeOnTheScreen();

    ask.mockResolvedValue('granted');
    await act(async () => fireEvent.press(screen.getByTestId('talk-from-IN_APP')));
    await act(async () => useVoipStore.setState({ error: null }));
    await pressStart();
    expect(callsTo(voip.CrmAppStartInAppCallDocument)).toHaveLength(1);
  });

  it('shows why a refused in-app call was not placed', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          voip.CrmAppStartInAppCallDocument,
          () => ({
            startCrmPortalCall: {
              ok: false,
              message: 'Vobiz is not set up.',
              code: 'IN_APP_UNAVAILABLE',
              log_id: null,
            },
          }),
        ],
      ]),
    );
    await open();
    await pressStart();
    expect(screen.getByText('Vobiz is not set up.')).toBeOnTheScreen();
  });

  it('closes a logged call the app could not dial, and offers the phone or another try', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          voip.CrmAppStartInAppCallDocument,
          () => {
            // Calling dropped while the call was being logged.
            useVoipStore.setState({ state: 'registering' });
            return placed;
          },
        ],
      ]),
    );
    status = 'FAILED';
    await open();
    await pressStart();
    await waitFor(() =>
      expect(callsTo(docs.CrmAppControlCallDocument)[0]?.[1]).toEqual({
        log_id: 'log1',
        action: 'END',
      }),
    );
    expect(commands()).not.toContainEqual(expect.objectContaining({ type: 'call' }));
    expect(await screen.findByText(/Calling from here is not ready yet/)).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByTestId('voip-retry')));
    await waitFor(() => expect(commands()).toContainEqual({ type: 'login', token: 'jwt-1' }));
    expect(screen.queryByTestId('voip-error')).toBeNull();
    // Still not signed in: the phone is offered again.
    await post({ type: 'error', error: 'NOT_REGISTERED' });

    await act(async () => fireEvent.press(screen.getByTestId('voip-use-phone')));
    expect(callsTo(docs.CrmAppStartCallDocument)[0]?.[1]).toMatchObject({ provider: 'VOBIZ' });
  });

  it('calls again from the app after an in-app call ends', async () => {
    status = 'COMPLETED';
    await open();
    await pressStart();
    await act(async () => useCallStore.setState({ status: 'COMPLETED' }));
    await act(async () => fireEvent.press(await screen.findByTestId('call-again')));
    expect(callsTo(voip.CrmAppStartInAppCallDocument)).toHaveLength(2);
  });

  it('keeps the microphone on in the background on Android, with the speaker on demand', async () => {
    mockNative.on = true;
    await open();
    await pressStart();
    await connected();
    expect(mockNative.phone.startVoipCall).toHaveBeenCalledWith({
      channelName: 'Calls from the app',
      title: 'On a call with Smash Arena',
      body: 'Duncit CRM is using the microphone for this call.',
    });
    // A headset or the earpiece first; the speaker when asked.
    expect(mockNative.phone.setSpeaker).toHaveBeenLastCalledWith(false);
    await act(async () => fireEvent.press(screen.getByTestId('call-speaker')));
    expect(mockNative.phone.setSpeaker).toHaveBeenLastCalledWith(true);
    await act(async () => fireEvent.press(screen.getByTestId('call-speaker')));
    expect(mockNative.phone.setSpeaker).toHaveBeenLastCalledWith(false);

    await act(async () => useCallStore.setState({ status: 'COMPLETED' }));
    expect(mockNative.phone.stopVoipCall).toHaveBeenCalled();
    expect(useVoipStore.getState().speaker).toBe(false);
    expect(screen.queryByTestId('call-speaker')).toBeNull();
  });
});

describe('The in-app call line', () => {
  const ready = () => {
    const send = jest.fn();
    useVoipStore.setState({ available: true, state: 'ready', send });
    return send;
  };

  it('calls a contact with no name of their own from the app', async () => {
    const send = ready();
    act(() => useCallStore.setState({ ...IDLE_CALL, lead: { ...LEAD, contactName: undefined } }));
    await act(async () =>
      useCallStore.getState().start('Could not place the call.', 'VOBIZ', 'IN_APP'),
    );
    expect(callsTo(voip.CrmAppStartInAppCallDocument)[0]?.[1]).toMatchObject({
      contact_name: null,
    });
    expect(send).toHaveBeenCalledWith({ type: 'call', logId: 'log1', to: '9811000001' });
  });

  it('leaves the app’s line alone for an action it has no part in (the server refuses hold)', async () => {
    const send = ready();
    act(() =>
      useCallStore.setState({
        ...IDLE_CALL,
        lead: LEAD,
        logId: 'log1',
        status: 'IN_PROGRESS',
        inApp: true,
      }),
    );
    await act(async () => {
      await useCallStore.getState().control('HOLD', 'Could not place the call.');
    });
    expect(callsTo(docs.CrmAppControlCallDocument)[0]?.[1]).toEqual({
      log_id: 'log1',
      action: 'HOLD',
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('offers only Try again when the contact was busy: the phone would not help', () => {
    useVoipStore.setState({ available: true, state: 'ready', error: 'BUSY' });
    renderWithTheme(<TalkFromPicker value="IN_APP" onChange={jest.fn()} disabled={false} />);
    expect(screen.getByText('The contact is busy.')).toBeOnTheScreen();
    expect(screen.getByTestId('voip-retry')).toBeOnTheScreen();
    expect(screen.queryByTestId('voip-use-phone')).toBeNull();
  });
});

describe('The minimised in-app call', () => {
  it('offers Mute even on a carrier without hold', async () => {
    serve();
    act(() =>
      useCallStore.setState({
        ...IDLE_CALL,
        lead: LEAD,
        logId: 'log1',
        status: 'IN_PROGRESS',
        provider: 'VOBIZ',
        inApp: true,
      }),
    );
    renderWithTheme(<MinimizedCallBar lead={LEAD} />);
    expect(await screen.findByTestId('call-bar-mute')).toBeOnTheScreen();
  });
});
