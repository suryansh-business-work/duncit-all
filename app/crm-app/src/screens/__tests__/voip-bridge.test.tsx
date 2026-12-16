import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { logs } from '@duncit/logs';
import { CRM_VOIP_HEARTBEAT_MS } from '@duncit/utils';

import { useVoipStore } from '@/features/calls/voip/voipStore';
import { voipPlatform } from '@/features/calls/voip/voipEvents';
import * as voip from '@/graphql/voip';
import { gqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithTheme } from '@/test-utils';
import { VoipBridge } from '../call/VoipBridge';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** The hidden calling page: signed in to Vobiz while the agent is, and only while the server offers it. */

const { __injected: injected } = jest.requireMock('react-native-webview') as {
  __injected: jest.Mock;
};
const request = gqlRequest as jest.Mock;
// The page is hidden from screen readers: it has nothing to show.
const HIDDEN = { includeHiddenElements: true };

type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (over: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = over.get(doc);
    if (handler) return handler(vars);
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
/** What the app told the page, as the commands it ran. */
const commands = () =>
  injected.mock.calls.map(([script]: [string]) =>
    JSON.parse(script.slice(script.indexOf('(', 25) + 1, script.lastIndexOf(')'))),
  );
const page = () => screen.getByTestId('voip-bridge', HIDDEN);
const post = (event: unknown) =>
  act(async () =>
    fireEvent(page(), 'message', {
      nativeEvent: { data: typeof event === 'string' ? event : JSON.stringify(event) },
    }),
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  useVoipStore.getState().reset();
  useAuthStore.setState({ status: 'signedIn' });
  serve();
});

describe('VoipBridge', () => {
  it('loads the calling page from the CRM portal and signs it in with a fresh token', async () => {
    renderWithTheme(<VoipBridge />);
    expect(await screen.findByTestId('voip-bridge', HIDDEN)).toHaveProp('source', {
      uri: 'https://staging.crm.duncit.com/voip-bridge.html',
    });
    expect(useVoipStore.getState().available).toBe(true);
    await post({ type: 'loaded' });
    expect(commands()).toEqual([{ type: 'login', token: 'jwt-1' }]);
    expect(injected.mock.calls[0]?.[0]).toMatch(/^window\.duncitVoip&&window\.duncitVoip\(/);
  });

  it('folds the page’s state and errors in, and answers each renewal with a new token', async () => {
    renderWithTheme(<VoipBridge />);
    await screen.findByTestId('voip-bridge', HIDDEN);
    await post({ type: 'state', state: 'ready' });
    await post({ type: 'error', error: 'NETWORK' });
    expect(useVoipStore.getState()).toMatchObject({ state: 'ready', error: 'NETWORK' });
    await post({ type: 'needToken' });
    expect(commands()).toEqual([{ type: 'token', token: 'jwt-1' }]);
    // The SDK's "placed" carries nothing to show; a refusal comes as its own error.
    await post({ type: 'placed', ok: false });
    await post('not json');
    await post({ type: 'dial' });
    expect(commands()).toHaveLength(1);
  });

  it('tells the server whether this phone is signed in, on each change and every few minutes', async () => {
    jest.useFakeTimers();
    renderWithTheme(<VoipBridge />);
    await screen.findByTestId('voip-bridge', HIDDEN);
    await post({ type: 'report', registered: false, reason: 'INVALID_ACCESS_TOKEN_GRANTS' });
    expect(callsTo(voip.CrmAppReportVoipStatusDocument)[0]?.[1]).toEqual({
      platform: voipPlatform(),
      registered: false,
      error: 'INVALID_ACCESS_TOKEN_GRANTS',
    });

    await post({ type: 'state', state: 'ready' });
    await act(async () => jest.advanceTimersByTime(CRM_VOIP_HEARTBEAT_MS));
    expect(callsTo(voip.CrmAppReportVoipStatusDocument).at(-1)?.[1]).toMatchObject({
      registered: true,
      error: null,
    });
    await post({ type: 'state', state: 'error' });
    await act(async () => jest.advanceTimersByTime(CRM_VOIP_HEARTBEAT_MS));
    expect(callsTo(voip.CrmAppReportVoipStatusDocument).at(-1)?.[1]).toMatchObject({
      registered: false,
    });
  });

  it('says calling could not sign in when the server refuses a token, and signs in again on Try again', async () => {
    const warn = jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => undefined);
    let refusals = 2;
    serve(
      new Map<unknown, Handler>([
        [
          voip.CrmAppVoipTokenDocument,
          () => {
            refusals -= 1;
            if (refusals === 1)
              return {
                crmVoipToken: {
                  ok: false,
                  message: 'No',
                  code: 'X',
                  token: null,
                  expires_at: null,
                },
              };
            if (refusals === 0) throw new Error('offline');
            return {
              crmVoipToken: { ok: true, message: '', code: null, token: 'jwt-2', expires_at: null },
            };
          },
        ],
      ]),
    );
    renderWithTheme(<VoipBridge />);
    await screen.findByTestId('voip-bridge', HIDDEN);
    await post({ type: 'loaded' });
    expect(useVoipStore.getState()).toMatchObject({ state: 'error', error: 'TOKEN' });
    // The network fails too: still no token, and the reason is logged.
    await act(async () => useVoipStore.getState().retry());
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('crm-app/voip', 'token', { error: expect.any(Error) }),
    );
    expect(useVoipStore.getState().error).toBe('TOKEN');
    // Back online: the page says so, and the app signs in again.
    await post({ type: 'online' });
    await waitFor(() => expect(commands()).toEqual([{ type: 'login', token: 'jwt-2' }]));
    warn.mockRestore();
  });

  it('stays signed in when the network comes back and nothing had dropped', async () => {
    renderWithTheme(<VoipBridge />);
    await screen.findByTestId('voip-bridge', HIDDEN);
    await post({ type: 'state', state: 'ready' });
    await post({ type: 'online' });
    expect(useVoipStore.getState().attempt).toBe(0);
    expect(callsTo(voip.CrmAppVoipTokenDocument)).toHaveLength(0);
  });

  it('drops a token that comes back after the page was closed', async () => {
    let answer: (value: unknown) => void = () => undefined;
    serve(
      new Map<unknown, Handler>([
        [voip.CrmAppVoipTokenDocument, () => new Promise((r) => (answer = r))],
      ]),
    );
    const view = renderWithTheme(<VoipBridge />);
    await screen.findByTestId('voip-bridge', HIDDEN);
    await post({ type: 'loaded' });
    act(() => useAuthStore.setState({ status: 'signedOut' }));
    view.rerender(<VoipBridge />);
    await act(async () =>
      answer({
        crmVoipToken: { ok: true, message: '', code: null, token: 'late', expires_at: null },
      }),
    );
    expect(commands()).not.toContainEqual({ type: 'login', token: 'late' });
  });

  it('says calling is unavailable when the page does not load', async () => {
    renderWithTheme(<VoipBridge />);
    await screen.findByTestId('voip-bridge', HIDDEN);
    act(() => fireEvent(page(), 'error', { nativeEvent: { description: 'net::ERR' } }));
    expect(useVoipStore.getState()).toMatchObject({ state: 'error', error: 'NOT_REGISTERED' });
  });

  it('signs out of calling and tells the server when the agent signs out', async () => {
    const view = renderWithTheme(<VoipBridge />);
    await screen.findByTestId('voip-bridge', HIDDEN);
    await post({ type: 'state', state: 'ready' });
    act(() => useAuthStore.setState({ status: 'signedOut' }));
    view.rerender(<VoipBridge />);
    expect(screen.queryByTestId('voip-bridge', HIDDEN)).toBeNull();
    expect(commands()).toEqual([{ type: 'logout' }]);
    await waitFor(() =>
      expect(callsTo(voip.CrmAppReportVoipStatusDocument).at(-1)?.[1]).toMatchObject({
        registered: false,
      }),
    );
    expect(useVoipStore.getState()).toMatchObject({ available: false, state: 'off', send: null });
  });

  it('stays out of the way when the server does not offer calling from the app, or is older', async () => {
    serve(
      new Map<unknown, Handler>([
        [voip.CrmAppInAppCallingDocument, () => ({ crmCallSetup: { in_app_available: false } })],
      ]),
    );
    renderWithTheme(<VoipBridge />);
    await waitFor(() => expect(callsTo(voip.CrmAppInAppCallingDocument)).toHaveLength(1));
    expect(screen.queryByTestId('voip-bridge', HIDDEN)).toBeNull();

    serve(
      new Map<unknown, Handler>([
        [
          voip.CrmAppInAppCallingDocument,
          () => {
            throw new Error('Cannot query field "in_app_available"');
          },
        ],
      ]),
    );
    renderWithTheme(<VoipBridge />);
    await waitFor(() => expect(callsTo(voip.CrmAppInAppCallingDocument)).toHaveLength(2));
    expect(screen.queryByTestId('voip-bridge', HIDDEN)).toBeNull();
    expect(useVoipStore.getState().available).toBe(false);
  });

  it('asks nothing before sign-in', () => {
    useAuthStore.setState({ status: 'signedOut' });
    renderWithTheme(<VoipBridge />);
    expect(request).not.toHaveBeenCalled();
  });

  it('names the platform the Tech portal lists the phone under', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    expect(voipPlatform()).toBe('ANDROID');
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect(voipPlatform()).toBe('IOS');
  });
});
