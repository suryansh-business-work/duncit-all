import { AppState, Text } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { IDLE_CALL, type CallLead } from '@/features/calls/callLine';
import { CALL_IDLE_POLL_MS, useCallStore } from '@/features/calls/callStore';
import * as docs from '@/graphql/call';
import { navigationRef } from '@/navigation/navigationRef';
import { gqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithTheme } from '@/test-utils';
import { CallDock } from '../call/CallDock';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: { isReady: jest.fn(() => true), navigate: jest.fn() },
}));

/** The minimised call under every screen: its status, Mute and End, the way back, and what brings it up. */

const request = gqlRequest as jest.Mock;
const LEAD: CallLead = {
  to: '9811000001',
  kind: 'VENUE_LEAD',
  leadId: 'v1',
  leadName: 'Smash Arena',
  contactName: 'Rohit',
};
const ACTIVE = {
  id: 'log1',
  entity_type: 'VENUE_LEAD',
  entity_id: 'v1',
  contact_name: 'Rohit',
  contact_value: '9811000001',
  status: 'IN_PROGRESS',
  answered_at: '2026-11-25T10:00:00.000Z',
  muted: false,
  on_hold: false,
  transcript_segments: [],
};
type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppActiveCallDocument) return { myActiveCrmCall: null };
    if (doc === docs.CrmAppReconcileCallDocument)
      return { reconcileCrmCall: { ok: true, status: 'COMPLETED' } };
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

/** What a screen inside the dock reads for the system bar's room. */
function Insets() {
  return <Text testID="screen-bottom">{String(useSafeAreaInsets().bottom)}</Text>;
}
const dock = () =>
  renderWithTheme(
    <SafeAreaInsetsContext.Provider value={{ top: 24, bottom: 34, left: 0, right: 0 }}>
      <CallDock>
        <Insets />
      </CallDock>
    </SafeAreaInsetsContext.Provider>,
  );
const live = (over: object = {}) =>
  act(() =>
    useCallStore.setState({
      ...IDLE_CALL,
      logId: 'log1',
      status: 'IN_PROGRESS',
      lead: LEAD,
      starting: false,
      busy: null,
      screen: null,
      ...over,
    }),
  );

/** The app in front (or not): React Native's jest setup leaves currentState unset. */
const appIs = (value: string) =>
  Object.defineProperty(AppState, 'currentState', { value, configurable: true });

beforeEach(() => {
  jest.clearAllMocks();
  appIs('active');
  act(() => {
    useCallStore.getState().stop();
    useAuthStore.setState({ status: 'signedIn' });
  });
  serve();
});
afterEach(() => {
  act(() => useCallStore.getState().stop());
});

describe('CallDock', () => {
  it('shows nothing without a call, and leaves the screens their own room', async () => {
    dock();
    await waitFor(() => expect(callsTo(docs.CrmAppActiveCallDocument)).toHaveLength(1));
    expect(screen.queryByTestId('call-dock')).toBeNull();
    expect(screen.getByTestId('screen-bottom')).toHaveTextContent('34');
  });

  it('brings a call still live on the server back when the app opens, under the screens', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppActiveCallDocument, () => ({ myActiveCrmCall: ACTIVE })],
      ]),
    );
    dock();
    expect(await screen.findByTestId('call-window-minimized')).toBeOnTheScreen();
    expect(screen.getByText('Rohit')).toBeOnTheScreen();
    expect(screen.getByText('In call')).toBeOnTheScreen();
    // The bar keeps clear of the system bar itself, so the screens above it need not.
    expect(screen.getByTestId('screen-bottom')).toHaveTextContent('0');
  });

  it('shows a call coming in while the app is open and on no call', async () => {
    jest.useFakeTimers();
    try {
      dock();
      await act(async () => undefined);
      expect(screen.queryByTestId('call-dock')).toBeNull();
      serve(
        new Map<unknown, Handler>([
          [
            docs.CrmAppActiveCallDocument,
            () => ({
              myActiveCrmCall: {
                ...ACTIVE,
                status: 'RINGING',
                answered_at: null,
                direction: 'INBOUND',
                call_phase: null,
              },
            }),
          ],
        ]),
      );
      await act(async () => {
        jest.advanceTimersByTime(CALL_IDLE_POLL_MS);
      });
      expect(await screen.findByText('Incoming call')).toBeOnTheScreen();
      expect(screen.getByText('Rohit')).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not look for calls in the background, during a call, or once signed out', async () => {
    jest.useFakeTimers();
    appIs('background');
    try {
      const view = dock();
      await act(async () => undefined);
      const before = callsTo(docs.CrmAppActiveCallDocument).length;
      await act(async () => {
        jest.advanceTimersByTime(CALL_IDLE_POLL_MS);
      });
      expect(callsTo(docs.CrmAppActiveCallDocument)).toHaveLength(before);

      appIs('active');
      live();
      await act(async () => {
        jest.advanceTimersByTime(CALL_IDLE_POLL_MS);
      });
      expect(callsTo(docs.CrmAppActiveCallDocument)).toHaveLength(before);

      act(() => useCallStore.getState().stop());
      act(() => useCallStore.setState({ starting: true }));
      await act(async () => {
        jest.advanceTimersByTime(CALL_IDLE_POLL_MS);
      });
      expect(callsTo(docs.CrmAppActiveCallDocument)).toHaveLength(before);

      act(() => useAuthStore.setState({ status: 'signedOut' }));
      act(() => useCallStore.setState({ starting: false }));
      await act(async () => {
        jest.advanceTimersByTime(CALL_IDLE_POLL_MS * 2);
      });
      expect(callsTo(docs.CrmAppActiveCallDocument)).toHaveLength(before);
      view.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it('stays out of the way while the call’s own screen is in front', async () => {
    dock();
    live({ screen: Symbol('call') });
    expect(screen.queryByTestId('call-dock')).toBeNull();
    act(() => useCallStore.setState({ screen: null }));
    expect(screen.getByTestId('call-dock')).toBeOnTheScreen();
  });

  it('goes back to the call when it is tapped', () => {
    dock();
    live();
    fireEvent.press(screen.getByTestId('call-bar-open'));
    expect(navigationRef.navigate).toHaveBeenCalledWith('Call', {
      kind: 'VENUE_LEAD',
      id: 'v1',
      to: '9811000001',
      leadName: 'Smash Arena',
      contactName: 'Rohit',
    });
    (navigationRef.isReady as jest.Mock).mockReturnValueOnce(false);
    fireEvent.press(screen.getByTestId('call-bar-open'));
    expect(navigationRef.navigate).toHaveBeenCalledTimes(1);
  });

  it('mutes and unmutes a connected call, and cannot before it is', async () => {
    dock();
    live({ status: 'RINGING' });
    expect(screen.getByText('Ringing…')).toBeOnTheScreen();
    expect(screen.getByTestId('call-bar-mute')).toBeDisabled();
    expect(screen.getByTestId('call-bar-end')).toBeEnabled();

    live({ busy: 'END' });
    expect(screen.getByTestId('call-bar-mute')).toBeDisabled();
    expect(screen.getByLabelText('Ending…')).toBeDisabled();

    live();
    expect(screen.getByTestId('call-bar-mute')).toBeEnabled();
    await act(async () => fireEvent.press(screen.getByTestId('call-bar-mute')));
    expect(callsTo(docs.CrmAppControlCallDocument)[0]?.[1]).toEqual({
      log_id: 'log1',
      action: 'MUTE',
    });
    await act(async () => fireEvent.press(screen.getByLabelText('Unmute')));
    expect(callsTo(docs.CrmAppControlCallDocument)[1]?.[1]).toMatchObject({ action: 'UNMUTE' });
  });

  it('offers Mute only where the call’s carrier can hold, once it knows', async () => {
    const carrier = (provider: string, supports_hold: boolean) => ({
      provider,
      configured: true,
      missing: [],
      from_number: null,
      recording_enabled: true,
      live_transcription: true,
      supports_hold,
      realtime_ai: false,
    });
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppCallSetupDocument,
          () => ({
            crmCallSetup: {
              configured: true,
              missing: [],
              recording_enabled: true,
              live_transcription: true,
              can_configure: false,
              provider: 'TWILIO',
              providers: [carrier('TWILIO', true), carrier('VOBIZ', false)],
            },
          }),
        ],
      ]),
    );
    dock();
    live({ provider: 'VOBIZ' });
    await waitFor(() => expect(callsTo(docs.CrmAppCallSetupDocument)).toHaveLength(1));
    expect(screen.queryByTestId('call-bar-mute')).toBeNull();
    expect(screen.getByTestId('call-bar-end')).toBeEnabled();

    live({ provider: 'TWILIO' });
    expect(await screen.findByTestId('call-bar-mute')).toBeEnabled();
  });

  it('ends the call, then says it is over with its final duration until it is closed', async () => {
    dock();
    live({ answeredAt: new Date(Date.now() - 65_000).toISOString() });
    expect(screen.getByTestId('call-bar-duration')).toHaveTextContent('1:05');
    await act(async () => fireEvent.press(screen.getByTestId('call-bar-end')));
    expect(callsTo(docs.CrmAppControlCallDocument)[0]?.[1]).toEqual({
      log_id: 'log1',
      action: 'END',
    });
    expect(await screen.findByText('Call over')).toBeOnTheScreen();
    expect(screen.queryByTestId('call-bar-end')).toBeNull();
    expect(screen.getByTestId('call-bar-duration')).toHaveTextContent('1:05');
    fireEvent.press(screen.getByTestId('call-bar-close'));
    expect(screen.queryByTestId('call-dock')).toBeNull();
  });

  it('says why a control, or a call left while it was being placed, was refused', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppControlCallDocument, () => Promise.reject(new Error('Twilio is down'))],
      ]),
    );
    dock();
    live();
    await act(async () => fireEvent.press(screen.getByTestId('call-bar-end')));
    expect(screen.getByTestId('call-bar-error')).toHaveTextContent('Twilio is down');
    expect(screen.getByText('In call')).toBeOnTheScreen();

    live({ logId: null, status: null, error: 'No phone to ring you on.' });
    expect(screen.getByTestId('call-bar-error')).toHaveTextContent('No phone to ring you on.');
    expect(screen.getByTestId('call-bar-close')).toBeOnTheScreen();
    live({ logId: null, status: null, starting: true });
    expect(screen.queryByTestId('call-bar-close')).toBeNull();
  });

  it('forgets the call at sign-out', () => {
    dock();
    live();
    act(() => useAuthStore.setState({ status: 'signedOut' }));
    expect(screen.queryByTestId('call-dock')).toBeNull();
    expect(useCallStore.getState().logId).toBeNull();
  });
});
