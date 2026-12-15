import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { formatTime } from '@duncit/datetime';

import { useCallStore } from '@/features/calls/callStore';
import * as docs from '@/graphql/call';
import { dialNumber } from '@/services/dialer';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { CallScreen } from '../call/CallScreen';
import { CallLineCard } from '../settings/CallLineCard';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/dialer', () => ({ dialNumber: jest.fn() }));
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

/** A call on the CRM call line: the portal's call window, step for step. */

const request = gqlRequest as jest.Mock;
const dial = dialNumber as jest.Mock;
const SETUP = {
  configured: true,
  missing: [],
  from_number: '+15550100',
  agent_number: '+919811000009',
  agent_source: 'PROFILE',
  recording_enabled: true,
  live_transcription: true,
  can_configure: false,
};
const ACTIVE = {
  id: 'log1',
  entity_type: 'VENUE_LEAD',
  entity_id: 'v1',
  contact_name: 'Rohit',
  contact_value: '9811000001',
  status: 'IN_PROGRESS',
  answered_at: new Date().toISOString(),
  muted: false,
  on_hold: false,
  transcript_segments: [
    { seq: 1, speaker: 'AGENT', text: 'Hello from Duncit', at: '2026-11-25T10:00:00.000Z' },
  ],
};

type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppCallSetupDocument) return { crmCallSetup: SETUP };
    if (doc === docs.CrmAppActiveCallDocument) return { myActiveCrmCall: null };
    if (doc === docs.CrmAppStartCallDocument)
      return { startCrmPortalCall: { ok: true, message: '', code: null, log_id: 'log1' } };
    if (doc === docs.CrmAppReconcileCallDocument)
      return { reconcileCrmCall: { ok: true, status: 'RINGING' } };
    if (doc === docs.CrmAppControlCallDocument)
      return {
        controlCrmCall: {
          ok: true,
          message: '',
          status: 'IN_PROGRESS',
          muted: vars.action === 'MUTE',
          on_hold: false,
        },
      };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);

const startCall = async () => {
  const view = renderWithTheme(<CallScreen />);
  const start = await screen.findByTestId('call-start');
  await waitFor(() => expect(start).not.toBeDisabled());
  await act(async () => fireEvent.press(start));
  return view;
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  act(() => useCallStore.getState().stop());
  serve();
});

describe('CallScreen', () => {
  it('shows the numbers and what the call records, then places it on the CRM call line', async () => {
    await startCall();
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'Call · Smash Arena' });
    expect(callsTo(docs.CrmAppStartCallDocument)[0]?.[1]).toEqual({
      entity_type: 'VENUE_LEAD',
      id: 'v1',
      contact_number: '9811000001',
      contact_name: 'Rohit',
      // A server older than carriers names no default: the call goes through whatever it uses.
      provider: null,
    });
    expect(await screen.findByText('Connecting…')).toBeOnTheScreen();
    expect(screen.getByText('+15550100')).toBeOnTheScreen();
    expect(screen.getByTestId('call-end')).toBeOnTheScreen();
  });

  it('follows the live call — its transcript, mute — and offers Call again once it is over', async () => {
    jest.useFakeTimers();
    await startCall();
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppReconcileCallDocument,
          () => ({ reconcileCrmCall: { ok: true, status: 'IN_PROGRESS' } }),
        ],
        [docs.CrmAppActiveCallDocument, () => ({ myActiveCrmCall: ACTIVE })],
      ]),
    );
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(await screen.findByText('Hello from Duncit')).toBeOnTheScreen();
    expect(screen.getByText('In call')).toBeOnTheScreen();
    // When it was said, as on the portal.
    expect(
      screen.getByText(`You · ${formatTime(new Date('2026-11-25T10:00:00.000Z'))}`),
    ).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('call-mute')));
    expect(callsTo(docs.CrmAppControlCallDocument)[0]?.[1]).toEqual({
      log_id: 'log1',
      action: 'MUTE',
    });
    expect(screen.getByText('Unmute')).toBeOnTheScreen();

    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppReconcileCallDocument,
          () => ({ reconcileCrmCall: { ok: true, status: 'COMPLETED' } }),
        ],
      ]),
    );
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(await screen.findByText('Call over')).toBeOnTheScreen();
    expect(screen.getByText(/saved to this lead’s Communication Log/)).toBeOnTheScreen();
    expect(screen.queryByTestId('call-end')).toBeNull();
    expect(screen.getByTestId('call-again')).toBeOnTheScreen();
  });

  it('says live updates are reconnecting when a status check fails', async () => {
    jest.useFakeTimers();
    await startCall();
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppReconcileCallDocument,
          () => {
            throw new Error('offline');
          },
        ],
      ]),
    );
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(await screen.findByTestId('call-connection-lost')).toBeOnTheScreen();
  });

  it('picks a live call for this lead back up, transcript so far included', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppActiveCallDocument,
          () => ({ myActiveCrmCall: { ...ACTIVE, status: 'RINGING' } }),
        ],
      ]),
    );
    renderWithTheme(<CallScreen />);
    expect(await screen.findByText('Ringing…')).toBeOnTheScreen();
    expect(screen.getByText('Hello from Duncit')).toBeOnTheScreen();
  });

  it('says why a call was not placed, in the server’s words or the portal’s', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppStartCallDocument,
          () => ({
            startCrmPortalCall: {
              ok: false,
              message: 'Finish your current call first.',
              code: 'BUSY_AGENT',
              log_id: null,
            },
          }),
        ],
      ]),
    );
    await startCall();
    expect(await screen.findByText('Finish your current call first.')).toBeOnTheScreen();

    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppStartCallDocument, () => Promise.reject(new Error('net'))],
      ]),
    );
    await act(async () => fireEvent.press(screen.getByTestId('call-start')));
    expect(await screen.findByTestId('call-error')).toBeOnTheScreen();
  });

  it('names what Twilio is missing, links an administrator to it, and offers a call from this phone', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppCallSetupDocument,
          () => ({
            crmCallSetup: {
              ...SETUP,
              configured: false,
              missing: ['auth_token'],
              can_configure: true,
            },
          }),
        ],
      ]),
    );
    dial.mockResolvedValue('dialer');
    renderWithTheme(<CallScreen />);
    expect(await screen.findByText('Twilio is not set up')).toBeOnTheScreen();
    expect(screen.getByText('Missing: Auth Token')).toBeOnTheScreen();
    expect(screen.getByTestId('call-start')).toBeDisabled();
    // Configure Twilio opens the settings inside the app, not the Tech portal.
    fireEvent.press(screen.getByTestId('twilio-configure'));
    expect(mockNav.navigate).toHaveBeenCalledWith('TwilioSetup');
    expect(Linking.openURL).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByTestId('call-sim')));
    expect(dial).toHaveBeenCalledWith('9811000001');
    expect(screen.getByText(/Your phone’s dialer opened/)).toBeOnTheScreen();
  });

  it('minimises a live call instead of ending it, and shows it again when the screen reopens', async () => {
    const view = await startCall();
    await screen.findByText('Connecting…');
    expect(useCallStore.getState().screen).not.toBeNull();
    fireEvent.press(screen.getByTestId('call-minimize'));
    expect(mockNav.goBack).toHaveBeenCalled();
    view.unmount();
    expect(useCallStore.getState()).toMatchObject({ logId: 'log1', screen: null });
    expect(callsTo(docs.CrmAppControlCallDocument)).toHaveLength(0);

    renderWithTheme(<CallScreen />);
    expect(screen.getByText('Connecting…')).toBeOnTheScreen();
    expect(screen.getByTestId('call-end')).toBeOnTheScreen();
    // Nothing to minimise before a call, or once it is over.
    act(() => useCallStore.setState({ status: 'COMPLETED' }));
    expect(screen.queryByTestId('call-minimize')).toBeNull();
  });

  it('shows the call the agent is on, and says to finish it, when opened for someone else', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppActiveCallDocument,
          () => ({
            myActiveCrmCall: {
              ...ACTIVE,
              entity_id: 'v2',
              contact_name: 'Meera',
              contact_value: '9822000002',
            },
          }),
        ],
      ]),
    );
    renderWithTheme(<CallScreen />);
    expect(await screen.findByTestId('call-another-active')).toHaveTextContent(
      'Finish your current call before starting another.',
    );
    expect(screen.getByText('9822000002')).toBeOnTheScreen();
    expect(mockNav.setOptions).toHaveBeenLastCalledWith({ title: 'Call · Meera' });
    expect(screen.queryByTestId('call-start')).toBeNull();
  });
});

const carrier = (provider: 'TWILIO' | 'VOBIZ', over: Record<string, unknown> = {}) => ({
  provider,
  configured: true,
  missing: [],
  from_number: provider === 'TWILIO' ? '+15550100' : '+918071234567',
  recording_enabled: true,
  live_transcription: provider === 'TWILIO',
  supports_hold: provider === 'TWILIO',
  realtime_ai: provider === 'VOBIZ',
  ...over,
});
const BOTH = { ...SETUP, provider: 'TWILIO', providers: [carrier('TWILIO'), carrier('VOBIZ')] };
const serveSetup = (crmCallSetup: object) =>
  serve(new Map<unknown, Handler>([[docs.CrmAppCallSetupDocument, () => ({ crmCallSetup })]]));

describe('CallScreen carriers (Twilio and Vobiz)', () => {
  it('offers the carriers when both are set up, and calls through the picked one from its number', async () => {
    serveSetup(BOTH);
    renderWithTheme(<CallScreen />);
    const vobiz = await screen.findByTestId('call-provider-VOBIZ');
    // The default carrier is picked first, with its own caller ID.
    expect(screen.getByTestId('call-provider-TWILIO')).toBeChecked();
    expect(screen.getByText('+15550100')).toBeOnTheScreen();
    fireEvent.press(vobiz);
    expect(screen.getByText('+918071234567')).toBeOnTheScreen();
    // Vobiz records but does not transcribe live here.
    expect(screen.queryByText('Live transcript')).toBeNull();
    const start = screen.getByTestId('call-start');
    await waitFor(() => expect(start).not.toBeDisabled());
    await act(async () => fireEvent.press(start));
    expect(callsTo(docs.CrmAppStartCallDocument)[0]?.[1]).toMatchObject({ provider: 'VOBIZ' });

    // Vobiz bridges directly: only End is offered, and it says why.
    expect(await screen.findByText('Connecting…')).toBeOnTheScreen();
    expect(screen.queryByTestId('call-mute')).toBeNull();
    expect(screen.queryByTestId('call-hold')).toBeNull();
    expect(screen.getByTestId('call-controls-hint')).toHaveTextContent(
      'Mute and hold are not available on Vobiz calls.',
    );
    expect(screen.getByTestId('call-end')).toBeOnTheScreen();
  });

  it('names the one carrier instead of a choice, and calls through it', async () => {
    serveSetup({
      ...BOTH,
      providers: [carrier('TWILIO'), carrier('VOBIZ', { configured: false, missing: ['auth_id'] })],
    });
    await startCall();
    expect(screen.queryByTestId('call-provider-VOBIZ')).toBeNull();
    expect(callsTo(docs.CrmAppStartCallDocument)[0]?.[1]).toMatchObject({ provider: 'TWILIO' });
    // Twilio holds: Mute and Hold are offered.
    expect(await screen.findByTestId('call-mute')).toBeOnTheScreen();
  });

  it('shows the Vobiz notice, with its own fields, and opens the Vobiz settings', async () => {
    serveSetup({
      ...SETUP,
      configured: false,
      missing: ['auth_id'],
      can_configure: true,
      provider: 'VOBIZ',
      providers: [
        carrier('TWILIO', { configured: false, missing: ['account_sid'] }),
        carrier('VOBIZ', { configured: false, missing: ['auth_id'] }),
      ],
    });
    renderWithTheme(<CallScreen />);
    expect(await screen.findByText('Vobiz is not set up')).toBeOnTheScreen();
    expect(screen.getByText('Missing: Auth ID')).toBeOnTheScreen();
    expect(screen.getByTestId('call-start')).toBeDisabled();
    fireEvent.press(screen.getByTestId('carrier-configure-VOBIZ'));
    expect(mockNav.navigate).toHaveBeenCalledWith('TwilioSetup', { provider: 'VOBIZ' });
  });

  it('names the carrier the server refused, even when another was picked', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppCallSetupDocument, () => ({ crmCallSetup: { ...BOTH, can_configure: true } })],
        [
          docs.CrmAppStartCallDocument,
          () => ({
            startCrmPortalCall: {
              ok: false,
              message: 'Vobiz is not configured.',
              code: 'VOBIZ_NOT_CONFIGURED',
              log_id: null,
            },
          }),
        ],
      ]),
    );
    renderWithTheme(<CallScreen />);
    fireEvent.press(await screen.findByTestId('call-provider-VOBIZ'));
    const start = screen.getByTestId('call-start');
    await waitFor(() => expect(start).not.toBeDisabled());
    await act(async () => fireEvent.press(start));
    expect(await screen.findByTestId('carrier-setup-notice-VOBIZ')).toBeOnTheScreen();
    expect(screen.queryByTestId('call-error')).toBeNull();
  });
});

describe('CallLineCard', () => {
  it('shows each carrier with its own state, number and settings', async () => {
    serveSetup({
      ...BOTH,
      can_configure: true,
      providers: [carrier('TWILIO'), carrier('VOBIZ', { configured: false, missing: ['auth_id'] })],
    });
    renderWithTheme(<CallLineCard />);
    const twilio = within(await screen.findByTestId('call-line-TWILIO'));
    const vobiz = within(screen.getByTestId('call-line-VOBIZ'));
    expect(twilio.getByText('+15550100')).toBeOnTheScreen();
    expect(twilio.getByText('Used by default')).toBeOnTheScreen();
    expect(vobiz.queryByText('Used by default')).toBeNull();
    expect(vobiz.getByText('Missing: Auth ID')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('settings-twilio'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('TwilioSetup');
    fireEvent.press(screen.getByTestId('settings-carrier-VOBIZ'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('TwilioSetup', { provider: 'VOBIZ' });
  });

  it('shows the call line’s numbers and that calls are recorded and transcribed', async () => {
    renderWithTheme(<CallLineCard />);
    expect(await screen.findByText('+15550100')).toBeOnTheScreen();
    expect(screen.getByText('Recorded')).toBeOnTheScreen();
    expect(screen.getByText('Live transcript')).toBeOnTheScreen();
    expect(screen.queryByTestId('twilio-setup-notice')).toBeNull();
  });

  it('asks a user who cannot configure Twilio to ask an administrator', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppCallSetupDocument,
          () => ({
            crmCallSetup: {
              ...SETUP,
              configured: false,
              from_number: null,
              agent_number: null,
              recording_enabled: false,
              live_transcription: false,
            },
          }),
        ],
      ]),
    );
    renderWithTheme(<CallLineCard />);
    expect(
      await screen.findByText('Ask a Tech portal administrator to configure Twilio.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('No Number Configured')).toBeOnTheScreen();
  });
});
