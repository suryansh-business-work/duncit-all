jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@utils/googleServiceAccount', () => ({
  ...jest.requireActual('@utils/googleServiceAccount'),
  serviceAccountToken: jest.fn(),
}));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { serviceAccountToken } from '@utils/googleServiceAccount';
import { fcmSender } from '../../push.fcm';
import type { DevicePhone } from '../../push.note';

const env = getRuntimeEnvValue as jest.Mock;
const signIn = serviceAccountToken as jest.Mock;
const originalFetch = global.fetch;
const fetchMock = jest.fn();

/** A fresh account each time, so one test's access token is never another's. */
let account = 0;
const useAccount = (extra: Record<string, unknown> = { project_id: 'duncit-app' }) => {
  account += 1;
  env.mockResolvedValue(
    JSON.stringify({ client_email: `push${account}@duncit.test`, private_key: 'key', ...extra })
  );
};

const phone = (device: string): DevicePhone => ({ token: device, device_token: device, platform: 'android' });
const answer = (status: number, body: unknown = {}) => ({ ok: status === 200, status, json: async () => body });
const note = { title: 'Booking request', body: '2 h left', tag: 'venue-request:1', data: { link: '/venue-chat/1' } };

const sender = async () => {
  const send = await fcmSender();
  if (!send) throw new Error('expected a sender');
  return send;
};

beforeEach(() => {
  env.mockReset();
  signIn.mockReset().mockResolvedValue('access-token');
  fetchMock.mockReset().mockResolvedValue(answer(200));
  global.fetch = fetchMock as never;
});

afterAll(() => {
  global.fetch = originalFetch;
});

describe('fcmSender', () => {
  it('is off without a service account key', async () => {
    env.mockResolvedValue('   ');
    await expect(fcmSender()).resolves.toBeNull();
    expect(env).toHaveBeenCalledWith('FCM_SERVICE_ACCOUNT_JSON');
  });

  it.each([
    ['text that is not JSON', 'nope'],
    ['a key with no project', JSON.stringify({ client_email: 'a@b.test', private_key: 'key' })],
    ['a key whose project is not a name', JSON.stringify({ client_email: 'a@b.test', private_key: 'key', project_id: 7 })],
  ])('is off for %s, so Expo still sends', async (_name, json) => {
    env.mockResolvedValue(json);
    await expect(fcmSender()).resolves.toBeNull();
  });

  it('sends a data-only, high priority message the app’s notification library reads', async () => {
    useAccount();
    await expect((await sender())([phone('tok-1')], note)).resolves.toEqual(['ok']);

    expect(signIn).toHaveBeenCalledWith(expect.anything(), 'https://www.googleapis.com/auth/firebase.messaging');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://fcm.googleapis.com/v1/projects/duncit-app/messages:send');
    expect(init.headers.authorization).toBe('Bearer access-token');
    expect(JSON.parse(init.body)).toEqual({
      message: {
        token: 'tok-1',
        android: { priority: 'HIGH' },
        data: { title: 'Booking request', message: '2 h left', tag: 'venue-request:1', body: '{"link":"/venue-chat/1"}' },
      },
    });
  });

  it('shows nothing for a note without a title, and sends an empty message under a title with no text', async () => {
    useAccount();
    const send = await sender();
    await send([phone('a')], { data: { countdown_cancel: 'venue-request:1' } });
    await send([phone('b')], { title: 'Hello', data: {} });

    const sent = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).message.data);
    expect(sent[0]).toEqual({ body: '{"countdown_cancel":"venue-request:1"}' });
    expect(sent[1]).toEqual({ title: 'Hello', message: '', body: '{}' });
  });

  it('signs in once for many phones and keeps the token for the next send', async () => {
    useAccount();
    const send = await sender();
    const many = Array.from({ length: 51 }, (_, i) => phone(`tok-${i}`));
    await expect(send(many, note)).resolves.toHaveLength(51);
    await send([phone('again')], note);
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(52);
  });

  it('says which tokens are dead for good and which only failed', async () => {
    useAccount();
    fetchMock
      .mockResolvedValueOnce(answer(404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }))
      .mockResolvedValueOnce(answer(400, { error: { status: 'INVALID_ARGUMENT' } }))
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => Promise.reject(new Error('not JSON')) })
      .mockRejectedValueOnce(new Error('socket closed'));

    const results = await (await sender())([phone('a'), phone('b'), phone('c'), phone('d')], note);
    expect(results).toEqual(['gone', 'failed', 'failed', 'failed']);
  });

  it('signs in again after Google refuses the access token', async () => {
    useAccount();
    fetchMock.mockResolvedValueOnce(answer(401, { error: { status: 'UNAUTHENTICATED' } }));
    const send = await sender();
    await expect(send([phone('a')], note)).resolves.toEqual(['failed']);
    await expect(send([phone('a')], note)).resolves.toEqual(['ok']);
    expect(signIn).toHaveBeenCalledTimes(2);
  });

  it('fails every phone, and sends nothing, when the sign-in is refused', async () => {
    useAccount();
    signIn.mockRejectedValueOnce(new Error('invalid_grant'));
    await expect((await sender())([phone('a'), phone('b')], note)).resolves.toEqual(['failed', 'failed']);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
