import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { CRM_VOIP_TOKEN, REPORT_CRM_VOIP_STATUS } from '@/api/voip.gql';
import { createVobizClient } from '@/lib/vobizClient';
import { useVobizPhone } from '@/hooks/useVobizPhone';
import { createFakeVobiz, type FakeVobiz } from './fakeVobiz';

const apollo = vi.hoisted(() => ({ query: vi.fn(), mutate: vi.fn() }));

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  useApolloClient: () => apollo,
}));
vi.mock('@/lib/vobizClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/vobizClient')>()),
  createVobizClient: vi.fn(),
}));

const token = (over: Record<string, unknown> = {}) => ({
  data: { crmVoipToken: { ok: true, message: 'Ready', code: null, token: 'jwt-1', expires_at: '2026-12-16T14:00:00Z', ...over } },
});

let fake: FakeVobiz;

const reports = () =>
  apollo.mutate.mock.calls.map(([opts]) => {
    expect(opts.mutation).toBe(REPORT_CRM_VOIP_STATUS);
    return opts.variables;
  });

/** Mounts the phone and waits until it has handed the SDK its token. */
const signedIn = async () => {
  const hook = renderHook(({ on }) => useVobizPhone(on), { initialProps: { on: true } });
  await waitFor(() => expect(fake.client.loginWithAccessTokenGenerator).toHaveBeenCalled());
  return hook;
};

/** Signed in and registered with Vobiz. */
const ready = async () => {
  const hook = await signedIn();
  act(() => fake.emit('onLogin'));
  expect(hook.result.current.state).toBe('ready');
  return hook;
};

beforeEach(() => {
  fake = createFakeVobiz();
  vi.mocked(createVobizClient).mockResolvedValue(fake.client);
  apollo.query.mockResolvedValue(token());
  apollo.mutate.mockResolvedValue({ data: { reportCrmVoipStatus: true } });
});
afterEach(() => {
  // Unmount while the mocks still answer: unmounting reports this browser signed out.
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('useVobizPhone — signing in', () => {
  it('stays off, with no token and no SDK, while in-app calling is not available', () => {
    const { result } = renderHook(() => useVobizPhone(false));
    expect(result.current.state).toBe('off');
    expect(apollo.query).not.toHaveBeenCalled();
    expect(createVobizClient).not.toHaveBeenCalled();
  });

  it('signs in with the agent’s own token, then reports this browser as registered', async () => {
    const { result } = await signedIn();
    expect(result.current.state).toBe('registering');
    expect(apollo.query).toHaveBeenCalledWith({ query: CRM_VOIP_TOKEN, fetchPolicy: 'network-only' });
    // The first sign-in reuses the token already fetched.
    await expect(fake.token()).resolves.toBe('jwt-1');
    expect(apollo.query).toHaveBeenCalledTimes(1);

    act(() => fake.emit('onLogin'));
    expect(result.current.state).toBe('ready');
    expect(result.current.error).toBeNull();
    expect(reports()).toContainEqual({ platform: 'WEB', registered: true, error: null });
  });

  it('asks the server for a fresh token on every renewal, and hands the SDK null when it is refused', async () => {
    await signedIn();
    await fake.token();
    apollo.query.mockResolvedValueOnce(token({ token: 'jwt-2' }));
    await expect(fake.token()).resolves.toBe('jwt-2');
    apollo.query.mockResolvedValueOnce(token({ ok: false, token: null }));
    await expect(fake.token()).resolves.toBeNull();
    apollo.query.mockResolvedValueOnce({ data: undefined });
    await expect(fake.token()).resolves.toBeNull();
  });

  it('shows a sign-in error, without loading the SDK, when the server refuses a token', async () => {
    apollo.query.mockResolvedValue(token({ ok: false, code: 'IN_APP_UNAVAILABLE', token: null }));
    const { result } = renderHook(() => useVobizPhone(true));
    await waitFor(() => expect(result.current.state).toBe('error'));
    expect(result.current.error).toBe('TOKEN');
    expect(createVobizClient).not.toHaveBeenCalled();
  });

  it('treats a token request that fails on the network the same way', async () => {
    const warn = vi.spyOn(logs.portal.crm, 'warn').mockImplementation(() => undefined);
    const failure = new Error('Failed to fetch');
    apollo.query.mockRejectedValue(failure);
    const { result } = renderHook(() => useVobizPhone(true));
    await waitFor(() => expect(result.current.error).toBe('TOKEN'));
    expect(warn).toHaveBeenCalledWith('useVobizPhone', 'token', { error: failure });
  });

  it('says calling is not supported in a browser without WebRTC', async () => {
    fake.client.webRTC.mockReturnValue(false);
    const { result } = renderHook(() => useVobizPhone(true));
    await waitFor(() => expect(result.current.error).toBe('NOT_SUPPORTED'));
    expect(result.current.state).toBe('error');
    expect(fake.client.loginWithAccessTokenGenerator).not.toHaveBeenCalled();
  });

  it('says it is not ready when the SDK itself cannot load', async () => {
    const warn = vi.spyOn(logs.portal.crm, 'warn').mockImplementation(() => undefined);
    const failure = new Error('chunk failed');
    vi.mocked(createVobizClient).mockRejectedValue(failure);
    const { result } = renderHook(() => useVobizPhone(true));
    await waitFor(() => expect(result.current.error).toBe('NOT_REGISTERED'));
    expect(result.current.state).toBe('error');
    expect(warn).toHaveBeenCalledWith('useVobizPhone', 'signIn', { error: failure });
  });

  it('signs out and reports it on unmount, and when switched off', async () => {
    const { unmount } = await ready();
    unmount();
    expect(fake.client.logout).toHaveBeenCalled();
    expect(reports().at(-1)).toEqual({ platform: 'WEB', registered: false, error: null });

    const again = await ready();
    again.rerender({ on: false });
    expect(again.result.current.state).toBe('off');
  });

  it('drops a sign-in still under way when it unmounts: no SDK after the token, none after loading', async () => {
    let answer: (value: unknown) => void = () => undefined;
    apollo.query.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const first = renderHook(() => useVobizPhone(true));
    first.unmount();
    await act(async () => answer(token()));
    expect(createVobizClient).not.toHaveBeenCalled();

    let load: (value: unknown) => void = () => undefined;
    vi.mocked(createVobizClient).mockReturnValueOnce(new Promise((resolve) => (load = resolve)) as never);
    const second = renderHook(() => useVobizPhone(true));
    await waitFor(() => expect(createVobizClient).toHaveBeenCalled());
    second.unmount();
    await act(async () => load(fake.client));
    expect(fake.client.loginWithAccessTokenGenerator).not.toHaveBeenCalled();

    let fail: (reason: unknown) => void = () => undefined;
    vi.mocked(createVobizClient).mockReturnValueOnce(new Promise((_resolve, reject) => (fail = reject)) as never);
    const third = renderHook(() => useVobizPhone(true));
    await waitFor(() => expect(createVobizClient).toHaveBeenCalledTimes(2));
    third.unmount();
    await act(async () => fail(new Error('late')));
    expect(third.result.current.error).toBeNull();
  });

  it('tells the server every few minutes whether it is still signed in', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await ready();
    apollo.mutate.mockClear();
    await act(async () => vi.advanceTimersByTimeAsync(4 * 60_000));
    expect(reports()).toEqual([{ platform: 'WEB', registered: true, error: null }]);
  });

  it('signs in again when the network comes back after a drop, and on Try again', async () => {
    const { result } = await ready();
    act(() => globalThis.dispatchEvent(new Event('online')));
    expect(createVobizClient).toHaveBeenCalledTimes(1);

    act(() => fake.emit('onConnectionChange', { state: 'disconnected', reason: 'No Internet' }));
    expect(result.current.error).toBe('NETWORK');
    act(() => globalThis.dispatchEvent(new Event('online')));
    await waitFor(() => expect(createVobizClient).toHaveBeenCalledTimes(2));

    act(() => result.current.retry());
    await waitFor(() => expect(createVobizClient).toHaveBeenCalledTimes(3));
  });
});

describe('useVobizPhone — calling', () => {
  it('refuses to call before it is signed in', async () => {
    const { result } = await signedIn();
    let placed = true;
    act(() => {
      placed = result.current.call('log-1', '+91 98123 45678');
    });
    expect(placed).toBe(false);
    expect(result.current.error).toBe('NOT_REGISTERED');
    expect(fake.client.call).not.toHaveBeenCalled();
  });

  it('places the logged call with its log id in the X-VH-LogId header', async () => {
    const { result } = await ready();
    let placed = false;
    act(() => {
      placed = result.current.call('log-1', '+91 98123 45678');
    });
    expect(placed).toBe(true);
    expect(fake.client.call).toHaveBeenCalledWith('919812345678', { 'X-VH-LogId': 'log-1' });
  });

  it('reports a call the SDK would not place', async () => {
    fake.client.call.mockReturnValue(false);
    const { result } = await ready();
    act(() => {
      result.current.call('log-1', '9812345678');
    });
    expect(result.current.error).toBe('FAILED');
  });

  it('mutes, unmutes, hangs up and switches the microphone and speaker on the SDK', async () => {
    const { result } = await ready();
    act(() => {
      result.current.mute(true);
      result.current.mute(false);
      result.current.hangup();
      result.current.setMic('mic-2');
      result.current.setSpeaker('spk-2');
    });
    expect(fake.client.mute).toHaveBeenCalledTimes(1);
    expect(fake.client.unmute).toHaveBeenCalledTimes(1);
    expect(fake.client.hangup).toHaveBeenCalledTimes(1);
    expect(fake.client.audio.microphoneDevices.set).toHaveBeenCalledWith('mic-2');
    expect(fake.client.audio.speakerDevices.set).toHaveBeenCalledWith('spk-2');
  });

  it('does nothing on mute, hang up or a device change with no SDK loaded', () => {
    const { result } = renderHook(() => useVobizPhone(false));
    expect(() => {
      result.current.mute(true);
      result.current.mute(false);
      result.current.hangup();
      result.current.setMic('mic-2');
      result.current.setSpeaker('spk-2');
    }).not.toThrow();
  });
});

describe('useVobizPhone — the SDK’s events', () => {
  it('follows a call from dialling to talking to the end', async () => {
    const { result } = await ready();
    act(() => fake.emit('onCalling'));
    expect(result.current.state).toBe('calling');
    act(() => fake.emit('onCallAnswered'));
    expect(result.current.state).toBe('connected');
    act(() => fake.emit('onCallTerminated', { originator: 'remote', reason: 'BYE' }));
    expect(result.current.state).toBe('ready');
  });

  it('names why a call failed and stays ready for the next one', async () => {
    const { result } = await ready();
    act(() => fake.emit('onCallFailed', 'Busy'));
    expect(result.current.error).toBe('BUSY');
    expect(result.current.state).toBe('ready');
  });

  it('reads a failed sign-in: a bad token, or anything else as not registered', async () => {
    const { result } = await signedIn();
    act(() => fake.emit('onLoginFailed', 'INVALID_ACCESS_TOKEN'));
    expect(result.current.error).toBe('TOKEN');
    expect(result.current.state).toBe('error');
    expect(reports()).toContainEqual({ platform: 'WEB', registered: false, error: 'INVALID_ACCESS_TOKEN' });
    act(() => fake.emit('onLoginFailed', 'Failed to create user agent'));
    expect(result.current.error).toBe('NOT_REGISTERED');
  });

  it('treats only an unplanned disconnect as a network drop', async () => {
    const { result } = await ready();
    act(() => fake.emit('onConnectionChange', { state: 'disconnected', reason: 'Logout' }));
    act(() => fake.emit('onConnectionChange', { state: 'connected', reason: 'registered' }));
    act(() => fake.emit('onConnectionChange'));
    expect(result.current.state).toBe('ready');
    act(() => fake.emit('onConnectionChange', { state: 'disconnected' }));
    expect(result.current.error).toBe('NETWORK');
    expect(reports()).toContainEqual({ platform: 'WEB', registered: false, error: '' });
  });

  it('names a blocked or missing microphone, and ignores a granted one', async () => {
    const { result } = await ready();
    act(() => fake.emit('onMediaPermission', { status: 'success' }));
    act(() => fake.emit('onMediaPermission'));
    expect(result.current.error).toBeNull();
    act(() => fake.emit('onMediaPermission', { status: 'failure', error: 'NotAllowedError' }));
    expect(result.current.error).toBe('MIC_DENIED');
    act(() => fake.emit('onMediaPermission', { status: 'failure', error: 'NotFoundError' }));
    expect(result.current.error).toBe('NO_MIC');
  });

  it('reads a token without call rights and a browser without WebRTC', async () => {
    const { result } = await ready();
    act(() => fake.emit('onPermissionDenied', 'INVALID_ACCESS_TOKEN_GRANTS'));
    expect(result.current.error).toBe('TOKEN');
    act(() => fake.emit('onWebrtcNotSupported'));
    expect(result.current.error).toBe('NOT_SUPPORTED');
    expect(result.current.state).toBe('error');
  });
});
