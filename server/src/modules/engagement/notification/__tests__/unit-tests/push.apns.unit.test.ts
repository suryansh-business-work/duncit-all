jest.mock('node:http2', () => ({ __esModule: true, default: { connect: jest.fn() } }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/platform/appBuild/appRegistry', () => ({ configuredIdentifier: jest.fn() }));

import { EventEmitter } from 'node:events';
import { generateKeyPairSync } from 'node:crypto';
import http2 from 'node:http2';
import jwt from 'jsonwebtoken';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { configuredIdentifier } from '@modules/platform/appBuild/appRegistry';
import { apnsConnector, apnsSender } from '../../push.apns';
import { DIRECT_TIMEOUT_MS, type DevicePhone } from '../../push.note';

const env = getRuntimeEnvValue as jest.Mock;
const identifier = configuredIdentifier as jest.Mock;
const connect = http2.connect as jest.Mock;

const { privateKey, publicKey } = generateKeyPairSync('ec', {
  namedCurve: 'P-256',
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

type Reply = { status: number; body?: string } | 'error' | 'silence';

class FakeStream extends EventEmitter {
  sent = '';
  closed = false;
  private onTimeout: (() => void) | null = null;
  constructor(private readonly reply: Reply) {
    super();
  }
  setEncoding() {}
  setTimeout(ms: number, fn: () => void) {
    expect(ms).toBe(DIRECT_TIMEOUT_MS);
    this.onTimeout = fn;
  }
  close() {
    this.closed = true;
  }
  end(payload: string) {
    this.sent = payload;
    const reply = this.reply;
    queueMicrotask(() => {
      if (reply === 'silence') return this.onTimeout?.();
      if (reply === 'error') return this.emit('error', new Error('stream reset'));
      this.emit('response', { ':status': reply.status });
      if (reply.body) this.emit('data', reply.body);
      return this.emit('end');
    });
  }
}

class FakeSession extends EventEmitter {
  requests: { headers: Record<string, string>; stream: FakeStream }[] = [];
  close = jest.fn();
  replies: Reply[] = [];
  request(headers: Record<string, string>) {
    const stream = new FakeStream(this.replies[this.requests.length] ?? { status: 200 });
    this.requests.push({ headers, stream });
    return stream;
  }
}

let session: FakeSession;
/** A fresh Key ID each time, so one test's provider token is never another's. */
let keys = 0;
const useKey = (over: Record<string, string> = {}) => {
  keys += 1;
  const values: Record<string, string> = {
    APNS_AUTH_KEY_P8: privateKey.replaceAll('\n', ''),
    APNS_KEY_ID: `KEY${keys}`,
    APNS_TEAM_ID: 'TEAM1',
    APPLE_TEAM_ID: 'SIGNIN_TEAM',
    ...over,
  };
  env.mockImplementation(async (name: string) => values[name] ?? '');
};

const phone = (device: string, app: DevicePhone['app'] = null): DevicePhone => ({
  token: device,
  device_token: device,
  platform: 'ios',
  app,
});
const note = { title: 'Booking request', body: '2 h left', tag: 'venue-request:1', data: { link: '/venue-chat/1' } };

const sender = async () => {
  const send = await apnsSender();
  if (!send) throw new Error('expected a sender');
  return send;
};
const claims = (index: number) =>
  jwt.verify(session.requests[index].headers.authorization.replace('bearer ', ''), publicKey, {
    algorithms: ['ES256'],
    complete: true,
  });

beforeEach(() => {
  session = new FakeSession();
  connect.mockReset().mockReturnValue(session);
  identifier.mockReset().mockImplementation(async (app: string) => (app === 'VENUE' ? 'com.duncit.venuestudio' : 'com.duncit.mobile'));
  env.mockReset();
});

describe('apnsSender', () => {
  it.each(['APNS_AUTH_KEY_P8', 'APNS_KEY_ID'])('is off without %s', async (name) => {
    useKey({ [name]: '' });
    await expect(apnsSender()).resolves.toBeNull();
  });

  it('is off when neither Team ID is set', async () => {
    useKey({ APNS_TEAM_ID: '', APPLE_TEAM_ID: '' });
    await expect(apnsSender()).resolves.toBeNull();
  });

  it('addresses each app by its own bundle ID, signed with the .p8 key', async () => {
    useKey();
    await expect((await sender())([phone('aa11'), phone('bb22', 'VENUE')], note)).resolves.toEqual(['ok', 'ok']);

    expect(connect).toHaveBeenCalledWith('https://api.push.apple.com');
    expect(identifier).toHaveBeenCalledWith('DUNCIT', 'IOS');
    const [first, second] = session.requests;
    expect(first.headers).toMatchObject({
      ':method': 'POST',
      ':path': '/3/device/aa11',
      'apns-topic': 'com.duncit.mobile',
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'apns-collapse-id': 'venue-request:1',
    });
    expect(second.headers['apns-topic']).toBe('com.duncit.venuestudio');
    expect(JSON.parse(first.stream.sent)).toEqual({
      aps: { alert: { title: 'Booking request', body: '2 h left' }, sound: 'default', 'thread-id': 'venue-request:1' },
      body: { link: '/venue-chat/1' },
    });
    expect(claims(0)).toMatchObject({ header: { kid: `KEY${keys}` }, payload: { iss: 'TEAM1' } });
    expect(session.close).toHaveBeenCalled();
  });

  it('falls back to the Sign in with Apple Team ID, and groups nothing for an untagged push', async () => {
    useKey({ APNS_TEAM_ID: '' });
    await (await sender())([phone('aa11')], { title: 'Hello', body: 'There', data: {} });
    expect(claims(0)).toMatchObject({ payload: { iss: 'SIGNIN_TEAM' } });
    expect(session.requests[0].headers).not.toHaveProperty('apns-collapse-id');
    expect(JSON.parse(session.requests[0].stream.sent).aps).not.toHaveProperty('thread-id');
  });

  it('says which tokens are dead for good and which only failed', async () => {
    useKey();
    session.replies = [
      { status: 410, body: '{"reason":"Unregistered"}' },
      { status: 400, body: '{"reason":"BadDeviceToken"}' },
      { status: 400, body: '{"reason":"DeviceTokenNotForTopic"}' },
      { status: 500, body: 'not JSON' },
      { status: 500 },
      { status: 500, body: '{}' },
      'error',
      'silence',
    ];
    const results = await (await sender())(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((t) => phone(t)), note);
    expect(results).toEqual(['gone', 'gone', 'failed', 'failed', 'failed', 'failed', 'failed', 'failed']);
    expect(session.requests[7].stream.closed).toBe(true);
  });

  it('reuses the provider token until Apple rejects it', async () => {
    useKey();
    const sign = jest.spyOn(jwt, 'sign');
    const send = await sender();
    await send([phone('a')], note);
    session.replies = [{ status: 200 }, { status: 403, body: '{"reason":"ExpiredProviderToken"}' }];
    await expect(send([phone('a')], note)).resolves.toEqual(['failed']);
    expect(sign).toHaveBeenCalledTimes(1);
    await send([phone('a')], note);
    expect(sign).toHaveBeenCalledTimes(2);
    sign.mockRestore();
  });

  it('fails a phone whose app has no iOS bundle ID, without asking Apple', async () => {
    useKey();
    identifier.mockResolvedValue('');
    await expect((await sender())([phone('a'), phone('b', 'HOST')], note)).resolves.toEqual(['failed', 'failed']);
    expect(session.requests).toHaveLength(0);
  });

  it('survives a connection error without crashing the server', async () => {
    useKey();
    const send = await sender();
    session.replies = ['error'];
    const sending = send([phone('a')], note);
    expect(() => session.emit('error', new Error('ECONNRESET'))).not.toThrow();
    await expect(sending).resolves.toEqual(['failed']);
  });
});

describe('apnsConnector', () => {
  it('is off while the key is not configured', async () => {
    useKey({ APNS_KEY_ID: '' });
    await expect(apnsConnector()).resolves.toBeNull();
    expect(connect).not.toHaveBeenCalled();
  });

  it('addresses a Live Activity on the app’s liveactivity topic', async () => {
    useKey();
    const open = await apnsConnector();
    const apns = open!();

    await expect(apns.send({ token: 'start-1', type: 'liveactivity', payload: '{"aps":{}}' })).resolves.toBe('ok');
    apns.close();

    expect(session.requests[0].headers).toMatchObject({
      ':path': '/3/device/start-1',
      'apns-topic': 'com.duncit.mobile.push-type.liveactivity',
      'apns-push-type': 'liveactivity',
      'apns-priority': '10',
    });
    expect(session.requests[0].headers).not.toHaveProperty('apns-collapse-id');
    expect(session.requests[0].stream.sent).toBe('{"aps":{}}');
    expect(session.close).toHaveBeenCalled();
  });
});
