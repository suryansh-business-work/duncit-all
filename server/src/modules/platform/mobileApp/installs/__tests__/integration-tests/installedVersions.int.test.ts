/**
 * Installed versions against the store's live one, and the update notice to
 * everybody behind it. Real database, real inbox and push code; the store read
 * and Expo's push endpoint are mocked.
 */
// Browser push is not part of an update notice; web-push is ESM-only, so it is stood in for here as in the push suites.
jest.mock('web-push', () => ({ __esModule: true, default: { sendNotification: jest.fn(), setVapidDetails: jest.fn(), generateVAPIDKeys: jest.fn() } }));
jest.mock('../../storePresence', () => ({ storePresence: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { ExpoPushTokenModel, NotificationModel, UserNotificationModel } from '@modules/engagement/notification/notification.model';
import { MobileAppAuditModel } from '../../../mobileApp.model';
import { AppInstallVersionModel } from '../../appInstallVersion.model';
import { AppUpdateNoticeModel } from '../../appUpdateNotice.model';
import { activeDaysOf, installedVersions, stateOf } from '../../installedVersions';
import { canNotify, notifyOutdatedAppUsers, recentUpdateNotices } from '../../notifyOutdated';
import { storePresence } from '../../storePresence';

const STORE_URL = 'https://play.google.com/store/apps/details?id=com.duncit.mobile';
const live = (live_version: string | null) =>
  (storePresence as jest.Mock).mockResolvedValue({ configured: true, error: '', live: [], testing: [], live_version, store_url: STORE_URL });

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
const users = { a: new Types.ObjectId(), b: new Types.ObjectId(), c: new Types.ObjectId(), d: new Types.ObjectId(), e: new Types.ObjectId() };
const device = (user: Types.ObjectId, key: string, version: string, over: Record<string, unknown> = {}) =>
  AppInstallVersionModel.create({ app: 'DUNCIT', platform: 'ANDROID', device_key: key, user_id: user, version, first_seen_at: daysAgo(50), last_seen_at: daysAgo(1), ...over });

/** a: one phone current, one behind. b: behind. c: a build too old to say. d: ahead. e: behind, but not seen for 40 days. */
async function seed() {
  await device(users.a, 'a1', '1.87.1575');
  await device(users.a, 'a2', '1.86.0');
  await device(users.b, 'b1', '1.86.0');
  await device(users.c, 'c1', '');
  await device(users.d, 'd1', '1.88.0');
  await device(users.e, 'e1', '1.86.0', { last_seen_at: daysAgo(40) });
  // Other platforms and apps never count here.
  await device(users.b, 'b-ios', '1.0.0', { platform: 'IOS' });
  await device(users.b, 'b-venue', '1.0.0', { app: 'VENUE' });
}

const originalFetch = global.fetch;
let pushedTo: string[];
beforeEach(() => {
  pushedTo = [];
  global.fetch = jest.fn(async (_url: string, init: { body: string }) => {
    const chunk = JSON.parse(init.body) as { to: string }[];
    pushedTo.push(...chunk.map((m) => m.to));
    return { json: async () => ({ data: chunk.map(() => ({ status: 'ok' })) }) };
  }) as never;
});
afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

describe('installedVersions', () => {
  it('counts devices and people per version, newest first, against the live version', async () => {
    await seed();
    live('1.87.1575');
    const report = await installedVersions('DUNCIT', 'ANDROID', 30);
    expect(report.rows.map(({ version, state, devices, users: people }) => ({ version, state, devices, people }))).toEqual([
      { version: '1.88.0', state: 'NEWER', devices: 1, people: 1 },
      { version: '1.87.1575', state: 'LIVE', devices: 1, people: 1 },
      { version: '1.86.0', state: 'OUTDATED', devices: 2, people: 2 },
      { version: '', state: 'NOT_REPORTED', devices: 1, people: 1 },
    ]);
    // a updated on one phone, so only b is still behind.
    expect(report).toMatchObject({ active_days: 30, devices: 5, users: 4, outdated_devices: 2, outdated_users: 1, not_reported_devices: 1 });
    expect(report.rows[0].last_seen_at).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(storePresence).toHaveBeenCalledWith('DUNCIT', 'ANDROID', false);
  });

  it('widens to the window asked for, and reads the store again when asked', async () => {
    await seed();
    live('1.87.1575');
    const report = await installedVersions('DUNCIT', 'ANDROID', 90, true);
    expect(report).toMatchObject({ devices: 6, outdated_users: 2 });
    expect(storePresence).toHaveBeenCalledWith('DUNCIT', 'ANDROID', true);
  });

  it('compares nothing while the live version is unknown', async () => {
    await seed();
    live(null);
    const report = await installedVersions('DUNCIT', 'ANDROID');
    expect(new Set(report.rows.map((row) => row.state))).toEqual(new Set(['UNCOMPARED', 'NOT_REPORTED']));
    expect(report.outdated_users).toBe(0);
  });

  it('is empty for an app nobody has been seen on', async () => {
    live('1.0.0');
    expect(await installedVersions('VENUE', 'IOS')).toMatchObject({ rows: [], devices: 0, users: 0, outdated_users: 0 });
  });
});

describe('activeDaysOf and stateOf', () => {
  it('takes whole days from 1 to 365, and 30 when none are given', () => {
    expect(activeDaysOf(undefined)).toBe(30);
    expect(activeDaysOf(null)).toBe(30);
    expect(activeDaysOf(1)).toBe(1);
    expect(activeDaysOf(365)).toBe(365);
    for (const bad of [0, 366, 1.5, -3]) expect(() => activeDaysOf(bad)).toThrow('whole number from 1 to 365');
  });

  it('places a version against the live one', () => {
    expect(stateOf('1.2.0', '1.2')).toBe('LIVE');
    expect(stateOf('1.10.0', '1.9.0')).toBe('NEWER');
    expect(stateOf('1.9.0', '1.10.0')).toBe('OUTDATED');
    expect(stateOf('', '1.0.0')).toBe('NOT_REPORTED');
    expect(stateOf('1.0.0', null)).toBe('UNCOMPARED');
  });
});

const ops = { id: String(new Types.ObjectId()), email: 'ops@duncit.com', roles: ['TECH_MANAGER'] };
const input = (over: Record<string, unknown> = {}) => ({ title: 'Update Duncit', body: 'Duncit 1.87.1575 is ready.', active_days: 30, idempotency_key: 'press-0001', ...over });
const token = (user: Types.ObjectId, name: string, platform: string | null, app: string | null) => ExpoPushTokenModel.create({ user_id: user, token: `ExponentPushToken[${name}]`, platform, app });

describe('notifyOutdatedAppUsers', () => {
  beforeEach(async () => {
    await seed();
    live('1.87.1575');
  });

  it('sends one inbox message and one push to the app’s phones of everybody behind, and records it', async () => {
    await token(users.b, 'b-legacy', 'android', null);
    await token(users.b, 'b-venue', 'ANDROID', 'VENUE');
    await token(users.b, 'b-iphone', 'ios', 'DUNCIT');
    await token(users.a, 'a-phone', 'android', 'DUNCIT');
    const notice = await notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input(), ops);
    expect(notice).toMatchObject({ app: 'DUNCIT', platform: 'ANDROID', live_version: '1.87.1575', status: 'SENT', users: 1, delivered: 1, failed: 0, sent_by: 'ops@duncit.com' });
    expect(pushedTo).toEqual(['ExponentPushToken[b-legacy]']);
    const sent = await NotificationModel.findOne().lean();
    expect(sent).toMatchObject({ title: 'Update Duncit', link_url: STORE_URL, scope: 'USER', devices: ['ANDROID'], delivered_count: 1 });
    expect(String(sent?.sent_by)).toBe(ops.id);
    expect((await UserNotificationModel.find().lean()).map((row) => String(row.user_id))).toEqual([String(users.b)]);
    expect(await MobileAppAuditModel.findOne({ action: 'USERS_NOTIFIED' }).lean()).toMatchObject({ app: 'DUNCIT', platform: 'ANDROID', actor: 'ops@duncit.com' });
  });

  it('pushes a Venue Studio notice to Venue Studio phones only, never to the member app on the same account', async () => {
    await device(users.b, 'b-venue-2', '0.9.0', { app: 'VENUE' });
    await token(users.b, 'b-legacy', 'android', null);
    await token(users.b, 'b-venue', 'ANDROID', 'VENUE');
    expect(await notifyOutdatedAppUsers('VENUE', 'ANDROID', input(), ops)).toMatchObject({ app: 'VENUE', users: 1, delivered: 1 });
    expect(pushedTo).toEqual(['ExponentPushToken[b-venue]']);
  });

  it('sends once for the same press, and refuses a second notice for the same version within a day', async () => {
    const first = await notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input(), ops);
    expect(await notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input({ title: 'Changed' }), ops)).toEqual(first);
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input({ idempotency_key: 'press-0002' }), ops)).rejects.toThrow('already told about 1.87.1575');
    expect(await NotificationModel.countDocuments()).toBe(1);
  });

  it('refuses what it cannot or should not send', async () => {
    await expect(notifyOutdatedAppUsers('CRM', 'ANDROID', input(), ops)).rejects.toThrow('does not receive push notifications');
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input({ idempotency_key: 'short' }), ops)).rejects.toThrow('idempotency key');
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input({ idempotency_key: undefined }), ops)).rejects.toThrow('idempotency key');
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input({ title: '   ' }), ops)).rejects.toThrow('The title is empty.');
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input({ body: undefined }), ops)).rejects.toThrow('The body is empty.');
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input({ body: 'x'.repeat(241) }), ops)).rejects.toThrow('241 characters; at most 240');
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input({ active_days: 0 }), ops)).rejects.toThrow('Active days');
    live(null);
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input(), ops)).rejects.toThrow('live version could not be read');
    live('1.0.0');
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input(), ops)).rejects.toThrow('Nobody seen in the last 30 days is on a version older than 1.0.0.');
    expect(await AppUpdateNoticeModel.countDocuments()).toBe(0);
  });

  it('marks a delivery that failed, and lets a fresh press send again', async () => {
    jest.spyOn(NotificationModel, 'create').mockRejectedValueOnce(new Error('inbox down') as never);
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input(), ops)).rejects.toThrow('inbox down');
    expect(await AppUpdateNoticeModel.findOne({ idempotency_key: 'press-0001' }).lean()).toMatchObject({ status: 'FAILED', error: 'inbox down' });
    expect(logs.server.error).toHaveBeenCalledWith('mobileApp', 'updateNotice', expect.objectContaining({ app: 'DUNCIT' }));
    jest.spyOn(NotificationModel, 'create').mockRejectedValueOnce('quota' as never);
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input({ idempotency_key: 'press-0002' }), ops)).rejects.toBe('quota');
    expect(await AppUpdateNoticeModel.findOne({ idempotency_key: 'press-0002' }).lean()).toMatchObject({ status: 'FAILED', error: 'quota' });
    const sender = { id: 'not-an-object-id', roles: ['SUPER_ADMIN'] };
    expect(await notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input({ idempotency_key: 'press-0003' }), sender)).toMatchObject({ status: 'SENT', sent_by: 'not-an-object-id' });
    expect((await NotificationModel.findOne().lean())?.sent_by).toBeNull();
  });

  it('answers the same press arriving twice at once with the notice the first one made', async () => {
    const twin = await AppUpdateNoticeModel.create({ app: 'DUNCIT', platform: 'ANDROID', idempotency_key: 'press-0001', live_version: '1.87.1575', title: 't', body: 'b', status: 'FAILED', sent_by: 'ops' });
    jest.spyOn(AppUpdateNoticeModel, 'findOne').mockResolvedValueOnce(null);
    expect(await notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input(), ops)).toMatchObject({ id: String(twin._id), status: 'FAILED' });
    expect(await NotificationModel.countDocuments()).toBe(0);
  });

  it('passes on any other failure to record the notice', async () => {
    jest.spyOn(AppUpdateNoticeModel, 'create').mockRejectedValueOnce(new Error('disk full') as never);
    await expect(notifyOutdatedAppUsers('DUNCIT', 'ANDROID', input(), ops)).rejects.toThrow('disk full');
  });
});

describe('recentUpdateNotices and canNotify', () => {
  it('lists one app and platform’s notices, newest first', async () => {
    const make = (key: string, created_at: Date, platform = 'ANDROID') =>
      AppUpdateNoticeModel.create({ app: 'DUNCIT', platform, idempotency_key: key, live_version: '1.0.0', title: 't', body: 'b', sent_by: 'ops', created_at });
    await make('key-old-01', daysAgo(3));
    await make('key-new-01', daysAgo(1));
    await make('key-ios-01', daysAgo(0), 'IOS');
    const notices = await recentUpdateNotices('DUNCIT', 'ANDROID');
    expect(notices.map((notice) => notice.live_version && notice.status)).toEqual(['SENDING', 'SENDING']);
    expect(notices[0].created_at > notices[1].created_at).toBe(true);
    expect(await recentUpdateNotices('DUNCIT', 'ANDROID', 1)).toHaveLength(1);
  });

  it('knows Duncit CRM has no push', () => {
    expect(canNotify('CRM')).toBe(false);
    expect(canNotify('DUNCIT')).toBe(true);
    expect(canNotify('VENUE')).toBe(true);
  });
});
