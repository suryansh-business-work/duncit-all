const sendNotification = jest.fn();
const setVapidDetails = jest.fn();
const generateVAPIDKeys = jest.fn(() => ({ publicKey: 'public', privateKey: 'private' }));
jest.mock('web-push', () => ({
  __esModule: true,
  default: {
    generateVAPIDKeys: () => generateVAPIDKeys(),
    setVapidDetails: (...args: unknown[]) => setVapidDetails(...args),
    sendNotification: (...args: unknown[]) => sendNotification(...args),
  },
}));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } } }));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { ExpoPushTokenModel, PushKeyModel, PushSubscriptionModel, UserNotificationModel } from '../../notification.model';
import { writeInbox } from '../../notification.inbox';
import { expoGrouping, pushToDevices, tallyPushes } from '../../notification.push';
import { notificationService } from '../../notification.service';

/**
 * Pushes, one answer per device: what browsers and phones are sent, what is made
 * of their answers, and that everything that pushed before campaigns did still
 * sends and counts exactly what it did.
 */

const originalFetch = global.fetch;
type Answer = (message: { to: string }) => unknown;
let sent: { to: string; data: Record<string, unknown>; [key: string]: unknown }[][];

function expo(answer: Answer = () => ({ status: 'ok' })) {
  global.fetch = jest.fn(async (_url: string, init: { body: string }) => {
    const chunk = JSON.parse(init.body);
    sent.push(chunk);
    return { json: async () => ({ data: chunk.map(answer) }) };
  }) as never;
}

beforeEach(() => {
  sent = [];
  expo();
  sendNotification.mockResolvedValue(undefined);
});

afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

const someone = () => new Types.ObjectId();
const browser = (user_id: Types.ObjectId, endpoint = `https://push.test/${String(user_id)}`) => PushSubscriptionModel.create({ user_id, endpoint, p256dh: 'p', auth: 'a' });
const phone = (user_id: Types.ObjectId, platform: string | null, token = `${String(user_id)}-${platform}`) => ExpoPushTokenModel.create({ user_id, token, platform });
const message = { _id: 'n1', title: 'T', body: 'B', image_url: null, link_url: '/earn' };
const payloads = () => sendNotification.mock.calls.map(([, payload]) => JSON.parse(payload));

describe('what every notification has always pushed', () => {
  it('makes its signing keys once, and keeps them', async () => {
    const user = someone();
    await browser(user);
    expect(await notificationService.getPublicKey()).toBe('public');
    await notificationService.fanOutPush(message, [String(user)]);
    expect(generateVAPIDKeys).toHaveBeenCalledTimes(1);
    expect(setVapidDetails).toHaveBeenCalledTimes(1);
    expect(setVapidDetails).toHaveBeenCalledWith('mailto:admin@duncit.app', 'public', 'private');
    expect(await PushKeyModel.countDocuments()).toBe(1);
    expect(logs.server.info).toHaveBeenCalledWith('notification', 'ensureVapid', expect.anything());
  });

  it('is the same to a browser and to a phone as it was, with no campaign in it', async () => {
    const user = someone();
    await browser(user);
    await phone(user, 'android', 'tok');
    expect(await notificationService.fanOutPush(message, [String(user)])).toEqual({ delivered: 2, failed: 0 });
    expect(payloads()).toEqual([{ id: 'n1', title: 'T', body: 'B', link: '/earn' }]);
    expect(sendNotification.mock.calls[0][0]).toEqual({ endpoint: `https://push.test/${String(user)}`, keys: { p256dh: 'p', auth: 'a' } });
    expect(sent).toEqual([[{ to: 'tok', sound: 'default', title: 'T', body: 'B', data: { id: 'n1', link: '/earn', tag: null } }]]);
  });

  it('opens the app when it has no link, shows its picture, and groups what shares a tag', async () => {
    const user = someone();
    await browser(user);
    await phone(user, 'ios', 'tok');
    await notificationService.fanOutPush({ ...message, link_url: null, image_url: 'https://x.test/a.png', tag: 'chat:1' }, [String(user)]);
    expect(payloads()).toEqual([{ id: 'n1', title: 'T', body: 'B', image: 'https://x.test/a.png', link: '/', tag: 'chat:1' }]);
    expect(sent[0][0]).toMatchObject({ data: { link: '/', tag: 'chat:1' }, ...expoGrouping('chat:1') });
    expect(expoGrouping(null)).toEqual({});
  });

  it('reaches nobody when there is nobody to reach', async () => {
    expect(await notificationService.fanOutPush(message, [])).toEqual({ delivered: 0, failed: 0 });
    expect(await notificationService.fanOutExpoPush(message, [])).toEqual({ delivered: 0, failed: 0 });
    expect(await notificationService.fanOutExpoPush(message, [String(someone())])).toEqual({ delivered: 0, failed: 0 });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('is sent to phones a hundred at a time', async () => {
    const users = Array.from({ length: 150 }, someone);
    await ExpoPushTokenModel.insertMany(users.map((user_id) => ({ user_id, token: String(user_id), platform: 'ios' })));
    expect(await notificationService.fanOutExpoPush(message, users.map(String))).toEqual({ delivered: 150, failed: 0 });
    expect(sent.map((chunk) => chunk.length)).toEqual([100, 50]);
  });
});

describe('what is made of the answers', () => {
  it('forgets a browser that is gone, and keeps one that only failed', async () => {
    const [gone, missing, busy, fine] = Array.from({ length: 4 }, someone);
    for (const user of [gone, missing, busy, fine]) await browser(user);
    const status: Record<string, unknown> = { [String(gone)]: { statusCode: 410 }, [String(missing)]: { statusCode: 404 }, [String(busy)]: { statusCode: 503 } };
    sendNotification.mockImplementation(async ({ endpoint }: { endpoint: string }) => {
      const problem = status[endpoint.split('/').at(-1) ?? ''];
      if (problem) throw problem;
    });
    const everybody = [gone, missing, busy, fine].map(String);
    expect(await notificationService.fanOutPush(message, everybody)).toEqual({ delivered: 1, failed: 3 });
    expect((await PushSubscriptionModel.distinct('user_id')).map(String).sort()).toEqual([String(busy), String(fine)].sort());
  });

  it('keeps the pushes that were sent when a browser cannot be forgotten, or failed for no reason at all', async () => {
    const [gone, fine] = [someone(), someone()];
    await browser(gone);
    await browser(fine);
    sendNotification.mockImplementation(async ({ endpoint }: { endpoint: string }) => {
      if (endpoint.endsWith(String(gone))) throw Object.assign(new Error('gone'), { statusCode: 410 });
    });
    jest.spyOn(PushSubscriptionModel, 'deleteOne').mockRejectedValueOnce(new Error('away') as never);
    expect(await notificationService.fanOutPush(message, [String(gone), String(fine)])).toEqual({ delivered: 1, failed: 1 });
    expect(logs.server.warn).toHaveBeenCalledWith('notification', 'forgetDevice', { error: expect.any(Error) });

    sendNotification.mockRejectedValue(null);
    expect(await notificationService.fanOutPush(message, [String(fine)])).toEqual({ delivered: 0, failed: 1 });
  });

  it('counts what Expo took and refused, and drops a phone it no longer knows', async () => {
    const users = Array.from({ length: 4 }, someone);
    for (const [index, user] of users.entries()) await phone(user, 'android', `t${index}`);
    const answers: Record<string, unknown> = { t0: { status: 'ok' }, t1: { status: 'error', details: { error: 'DeviceNotRegistered' } }, t2: { status: 'error' }, t3: null };
    expo(({ to }) => answers[to]);
    expect(await notificationService.fanOutExpoPush(message, users.map(String))).toEqual({ delivered: 1, failed: 3 });
    expect((await ExpoPushTokenModel.distinct('token')).sort()).toEqual(['t0', 't2', 't3']);
  });

  it('is neither taken nor refused when Expo said nothing about it, and refused when it could not be reached', async () => {
    const user = someone();
    await phone(user, 'ios', 'tok');
    global.fetch = jest.fn(async () => ({ json: async () => null })) as never;
    expect(await notificationService.fanOutExpoPush(message, [String(user)])).toEqual({ delivered: 0, failed: 0 });
    global.fetch = jest.fn(async () => ({
      json: async () => {
        throw new Error('not json');
      },
    })) as never;
    expect(await pushToDevices(message, [String(user)], ['IOS'])).toEqual([{ user_id: String(user), device: 'IOS', accepted: null }]);

    global.fetch = jest.fn().mockRejectedValue(new Error('no network')) as never;
    expect(await notificationService.fanOutExpoPush(message, [String(user)])).toEqual({ delivered: 0, failed: 1 });
    expect(logs.server.error).toHaveBeenCalledWith('notification', 'sendExpoChunk', expect.objectContaining({ chunk_size: 1 }));
  });

  it('adds up', () => {
    const outcome = (accepted: boolean | null) => ({ user_id: 'u', device: null, accepted });
    expect(tallyPushes([outcome(true), outcome(false), outcome(null), outcome(true)])).toEqual({ delivered: 2, failed: 1 });
  });
});

describe('a push to chosen devices', () => {
  const campaign = { ...message, campaign_id: 'c1' };

  async function everywhere() {
    const user = someone();
    await browser(user);
    await phone(user, 'android');
    await phone(user, 'IOS');
    await phone(user, null);
    return String(user);
  }

  it.each([
    [['WEB'], ['WEB']],
    [['ANDROID'], ['ANDROID']],
    [['IOS'], ['IOS']],
    [['ANDROID', 'IOS'], ['ANDROID', 'IOS', null]],
    [['WEB', 'ANDROID', 'IOS'], ['WEB', 'ANDROID', 'IOS', null]],
  ] as const)('to %j reaches %j', async (devices, reached) => {
    const user = await everywhere();
    const outcomes = await pushToDevices(campaign, [user], devices);
    expect(outcomes.map((outcome) => outcome.device).sort()).toEqual([...reached].sort());
    expect(outcomes.every((outcome) => outcome.accepted && outcome.user_id === user)).toBe(true);
  });

  it('says which campaign it is beside the link, which is as it was', async () => {
    const user = await everywhere();
    await pushToDevices(campaign, [user], ['WEB', 'ANDROID']);
    expect(payloads()).toEqual([expect.objectContaining({ link: '/earn', campaign_id: 'c1' })]);
    expect(sent[0][0].data).toEqual({ id: 'n1', link: '/earn', tag: null, campaign_id: 'c1' });
  });
});

describe('an inbox', () => {
  it('is written once per person, and somebody who has it keeps it as it is', async () => {
    const notice = someone();
    const [first, second] = [someone(), someone()];
    await writeInbox(notice, [String(first)]);
    await UserNotificationModel.updateOne({ user_id: first }, { $set: { read_at: new Date() } });
    await writeInbox(notice, [String(first), String(second)], { campaign_id: 'c1', devices: ['IOS'] });
    const rows = await UserNotificationModel.find().lean();
    const of = (user: Types.ObjectId) => rows.find((row) => row.user_id.equals(user));
    expect(rows).toHaveLength(2);
    expect(of(first)?.read_at).not.toBeNull();
    expect(of(first)).not.toHaveProperty('campaign_id');
    expect(of(first)).not.toHaveProperty('devices');
    expect(of(second)).toMatchObject({ campaign_id: 'c1', devices: ['IOS'], read_at: null });
  });

  it('is not written for nobody', async () => {
    const write = jest.spyOn(UserNotificationModel, 'bulkWrite');
    await writeInbox(someone(), []);
    expect(write).not.toHaveBeenCalled();
  });
});
