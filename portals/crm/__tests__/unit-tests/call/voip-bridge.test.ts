import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CrmVoipBridgeEvent } from '@duncit/utils';
import { logs } from '@duncit/logs';
import { createVobizClient } from '@/lib/vobizClient';
import { createVoipBridge } from '@/voip-bridge/bridge';
import { createFakeVobiz, type FakeVobiz } from './fakeVobiz';

vi.mock('@/lib/vobizClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/vobizClient')>()),
  createVobizClient: vi.fn(),
}));

let fake: FakeVobiz;
let sent: CrmVoipBridgeEvent[];
let run: (raw: unknown) => Promise<void>;

const bridge = (createClient: () => Promise<never> | Promise<FakeVobiz['client']> = async () => fake.client) => {
  sent = [];
  run = createVoipBridge({ post: (event) => sent.push(event), createClient: createClient as never });
};
const signIn = async () => {
  await run({ type: 'login', token: 'jwt-1' });
  sent.length = 0;
};

beforeEach(() => {
  fake = createFakeVobiz();
  bridge();
});

describe('the CRM app’s calling page', () => {
  it('signs in with the app’s token and reports what the SDK says, as the CRM web does', async () => {
    await run(JSON.stringify({ type: 'login', token: 'jwt-1' }));
    expect(sent).toEqual([
      { type: 'state', state: 'registering' },
      { type: 'error', error: null },
    ]);
    await expect(fake.token()).resolves.toBe('jwt-1');

    sent.length = 0;
    fake.emit('onLogin');
    expect(sent).toEqual([
      { type: 'state', state: 'ready' },
      { type: 'error', error: null },
      { type: 'report', registered: true, reason: null },
    ]);
    fake.emit('onLoginFailed', 'INVALID_ACCESS_TOKEN');
    expect(sent).toContainEqual({ type: 'report', registered: false, reason: 'INVALID_ACCESS_TOKEN' });
  });

  it('asks the app for a fresh token on each renewal and hands the SDK its answer', async () => {
    await signIn();
    await fake.token();
    const renewal = fake.token();
    expect(sent).toEqual([{ type: 'needToken' }]);
    await run({ type: 'token', token: 'jwt-2' });
    await expect(renewal).resolves.toBe('jwt-2');

    const refused = fake.token();
    await run({ type: 'token', token: null });
    await expect(refused).resolves.toBeNull();
    // A token nobody asked for is ignored.
    await expect(run({ type: 'token', token: 'stray' })).resolves.toBeUndefined();
  });

  it('signs out of an earlier session before signing in again', async () => {
    await signIn();
    const second = createFakeVobiz();
    bridge(async () => second.client);
    await run({ type: 'login', token: 'a' });
    await run({ type: 'login', token: 'b' });
    expect(second.client.logout).toHaveBeenCalledTimes(1);
  });

  it('says calling is not supported without WebRTC, and not ready when the SDK cannot load', async () => {
    fake.client.webRTC.mockReturnValue(false);
    await run({ type: 'login', token: 'jwt-1' });
    expect(sent.slice(-2)).toEqual([
      { type: 'state', state: 'error' },
      { type: 'error', error: 'NOT_SUPPORTED' },
    ]);

    bridge(() => Promise.reject(new Error('offline')));
    await run({ type: 'login', token: 'jwt-1' });
    expect(sent.slice(-2)).toEqual([
      { type: 'state', state: 'error' },
      { type: 'error', error: 'NOT_REGISTERED' },
    ]);
  });

  it('places the logged call with its log id in the X-VH-LogId header', async () => {
    await signIn();
    await run({ type: 'call', logId: 'log-1', to: '+91 98123 45678' });
    expect(fake.client.call).toHaveBeenCalledWith('919812345678', { 'X-VH-LogId': 'log-1' });
    expect(sent).toEqual([{ type: 'placed', ok: true }]);
  });

  it('reports a call it could not place: refused by the SDK, or before signing in', async () => {
    await signIn();
    fake.client.call.mockReturnValue(false);
    await run({ type: 'call', logId: 'log-1', to: '9812345678' });
    expect(sent).toEqual([
      { type: 'placed', ok: false },
      { type: 'error', error: 'FAILED' },
    ]);

    bridge();
    await run({ type: 'call', logId: 'log-1', to: '9812345678' });
    expect(sent).toEqual([
      { type: 'placed', ok: false },
      { type: 'error', error: 'NOT_REGISTERED' },
    ]);
  });

  it('mutes, unmutes, hangs up and signs out on the app’s say', async () => {
    await signIn();
    await run({ type: 'mute', on: true });
    await run({ type: 'mute', on: false });
    await run({ type: 'hangup' });
    expect(fake.client.mute).toHaveBeenCalledTimes(1);
    expect(fake.client.unmute).toHaveBeenCalledTimes(1);
    expect(fake.client.hangup).toHaveBeenCalledTimes(1);
    await run({ type: 'logout' });
    expect(fake.client.logout).toHaveBeenCalled();
    expect(sent).toEqual([{ type: 'state', state: 'off' }]);
  });

  it('does nothing for a command before signing in, or one it cannot read', async () => {
    await run({ type: 'mute', on: true });
    await run({ type: 'mute', on: false });
    await run({ type: 'hangup' });
    await run({ type: 'logout' });
    await run({ type: 'dial', to: '1' });
    await run('not json');
    expect(sent).toEqual([{ type: 'state', state: 'off' }]);
  });
});

describe('the page itself', () => {
  it('tells the app it is loaded and runs the app’s commands', async () => {
    vi.mocked(createVobizClient).mockResolvedValue(fake.client as never);
    const posted: string[] = [];
    window.ReactNativeWebView = { postMessage: (message) => posted.push(message) };
    await import('@/voip-bridge/main');
    expect(posted).toEqual([JSON.stringify({ type: 'loaded' })]);
    window.dispatchEvent(new Event('online'));
    expect(posted).toEqual([JSON.stringify({ type: 'loaded' }), JSON.stringify({ type: 'online' })]);

    await window.duncitVoip?.({ type: 'login', token: 'jwt-1' });
    expect(fake.client.loginWithAccessTokenGenerator).toHaveBeenCalled();
  });

  it('logs a command that fails, and stays quiet outside the app', async () => {
    const { startVoipBridgePage } = await import('@/voip-bridge/main');
    const error = vi.spyOn(logs.portal.crm, 'error').mockImplementation(() => undefined);
    // Opened in a plain browser, there is no app to tell.
    const plain = () => new EventTarget() as unknown as Window;
    expect(() => startVoipBridgePage(plain())).not.toThrow();
    const quiet = plain();
    startVoipBridgePage(quiet);
    quiet.ReactNativeWebView = { postMessage: () => { throw new Error('bridge closed'); } };
    await quiet.duncitVoip?.({ type: 'logout' });
    expect(error).toHaveBeenCalledWith('voipBridge', 'command', { error: expect.any(Error) });
    error.mockRestore();
  });
});
