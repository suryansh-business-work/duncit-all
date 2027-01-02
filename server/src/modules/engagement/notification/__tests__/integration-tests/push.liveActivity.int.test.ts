/**
 * The iPhone Live Activity, against the database with Apple stood in for: what
 * starts a card, what only refreshes it, what ends it, and how the phone reports
 * the card's own token.
 */
jest.mock('../../push.apns', () => ({ apnsConnector: jest.fn(), apnsSender: jest.fn(async () => null) }));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { LiveActivityModel } from '../../liveActivity.model';
import { ExpoPushTokenModel } from '../../notification.model';
import { apnsConnector, type ApnsPush } from '../../push.apns';
import {
  endExpiredLiveActivities,
  endLiveActivitiesOf,
  registerLiveActivity,
  startLiveActivities,
  type LiveCard,
} from '../../push.liveActivity';
import type { DirectResult } from '../../push.note';

const HOUR = 3_600_000;
const connector = apnsConnector as jest.Mock;
let pushes: ApnsPush[];
let answer: DirectResult;
let close: jest.Mock;
let logError: jest.SpyInstance;

beforeEach(async () => {
  await LiveActivityModel.init();
  pushes = [];
  answer = 'ok';
  close = jest.fn();
  connector.mockReset().mockResolvedValue(() => ({
    send: async (push: ApnsPush) => {
      pushes.push(push);
      return answer;
    },
    close,
  }));
  logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
});

afterEach(() => {
  logError.mockRestore();
});

const card = (over: Partial<LiveCard> = {}): LiveCard => ({
  key: 'venue-request:1',
  title: 'Booking request',
  body: 'Answer by 6 PM',
  link: '/venue-chat/1',
  until: new Date(Date.now() + 10 * HOUR),
  urgent_at: new Date(Date.now() + 9 * HOUR),
  ...over,
});

const iPhone = async (over: Record<string, unknown> = {}) => {
  const user = new Types.ObjectId();
  const id = new Types.ObjectId().toString();
  await ExpoPushTokenModel.create({
    user_id: user,
    token: `ExponentPushToken[${id}]`,
    platform: 'ios',
    device_token: `device-${id}`,
    live_start_token: `start-${id}`,
    ...over,
  });
  return { user: String(user), token: `ExponentPushToken[${id}]`, device: `device-${id}`, start: `start-${id}` };
};

const apsOf = (push: ApnsPush) => JSON.parse(push.payload).aps;
const rows = () => LiveActivityModel.find().lean();

describe('startLiveActivities', () => {
  it('starts a card that ticks to the deadline and remembers it', async () => {
    const phone = await iPhone();
    const shown = card();

    await expect(startLiveActivities(shown, [phone.user])).resolves.toEqual([{ token: phone.token, user_id: phone.user }]);

    const [push] = pushes;
    expect(push).toMatchObject({ token: phone.start, type: 'liveactivity' });
    const [row] = await rows();
    expect(apsOf(push)).toMatchObject({
      event: 'start',
      'attributes-type': 'CountdownAttributes',
      'input-push-token': 1,
      attributes: { key: 'venue-request:1', link: '/venue-chat/1', ticket: row.ticket },
      'content-state': {
        title: 'Booking request',
        body: 'Answer by 6 PM',
        until: shown.until.getTime(),
        urgentAt: shown.urgent_at!.getTime(),
      },
      alert: { title: 'Booking request', body: 'Answer by 6 PM', sound: 'default' },
      'stale-date': Math.floor(shown.urgent_at!.getTime() / 1000),
    });
    expect(row).toMatchObject({ device_token: phone.device, closed: false, token: null });
    expect(close).toHaveBeenCalled();
  });

  it('goes stale at the deadline when the card is already red or never turns red', async () => {
    const phone = await iPhone();
    const until = new Date(Date.now() + HOUR / 2);

    await startLiveActivities(card({ until, urgent_at: new Date(Date.now() - 1000) }), [phone.user]);
    await startLiveActivities(card({ key: 'timed-offer:1', until, urgent_at: null }), [phone.user]);

    const atDeadline = Math.floor(until.getTime() / 1000);
    expect(pushes.map((push) => apsOf(push)['stale-date'])).toEqual([atDeadline, atDeadline]);
    expect(apsOf(pushes[1])['content-state'].urgentAt).toBe(0);
  });

  it('skips Android, iPhones that cannot be given a card and, for a named app, other apps', async () => {
    const android = await iPhone({ platform: 'android' });
    const old = await iPhone({ live_start_token: null });
    const studio = await iPhone({ app: 'VENUE' });

    await expect(startLiveActivities(card(), [android.user, old.user])).resolves.toEqual([]);
    await expect(startLiveActivities(card(), [studio.user], 'DUNCIT')).resolves.toEqual([]);
    expect(connector).not.toHaveBeenCalled();

    await expect(startLiveActivities(card(), [studio.user], 'VENUE')).resolves.toHaveLength(1);
    expect(pushes[0].app).toBe('VENUE');
  });

  it('sends nothing while the APNs key is not configured', async () => {
    connector.mockResolvedValue(null);
    const phone = await iPhone();

    await expect(startLiveActivities(card(), [phone.user])).resolves.toEqual([]);

    await expect(rows()).resolves.toEqual([]);
  });

  it('keeps no card Apple refused, so the phone gets the notification instead', async () => {
    const phone = await iPhone();
    answer = 'failed';

    await expect(startLiveActivities(card(), [phone.user])).resolves.toEqual([]);

    await expect(rows()).resolves.toEqual([]);
    const row = await ExpoPushTokenModel.findOne({ token: phone.token }).lean();
    expect(row?.live_start_token).toBe(phone.start);
  });

  it('forgets a push-to-start token Apple says is dead', async () => {
    const phone = await iPhone();
    answer = 'gone';

    await startLiveActivities(card(), [phone.user]);

    const row = await ExpoPushTokenModel.findOne({ token: phone.token }).lean();
    expect(row?.live_start_token).toBeNull();
  });

  it('refreshes a card already up without starting a second one or counting the phone as told', async () => {
    const phone = await iPhone();
    await startLiveActivities(card(), [phone.user]);

    // Not reported yet: only what is remembered changes.
    await expect(startLiveActivities(card({ body: '5 hours left' }), [phone.user])).resolves.toEqual([]);
    expect(pushes).toHaveLength(1);

    const [row] = await rows();
    await registerLiveActivity(row.ticket, 'card-token');
    await expect(startLiveActivities(card({ body: '4 hours left' }), [phone.user])).resolves.toEqual([]);

    expect(pushes[1]).toMatchObject({ token: 'card-token', type: 'liveactivity' });
    expect(apsOf(pushes[1])).toMatchObject({ event: 'update', 'content-state': { body: '4 hours left' } });
    expect(apsOf(pushes[1]).alert).toBeUndefined();
    await expect(rows()).resolves.toMatchObject([{ body: '4 hours left' }]);

    await startLiveActivities(card({ urgent_at: null }), [phone.user]);
    await expect(rows()).resolves.toMatchObject([{ urgent_at: null }]);
  });

  it('forgets a card the phone no longer has, so the next push starts a new one', async () => {
    const phone = await iPhone();
    await startLiveActivities(card(), [phone.user]);
    const [row] = await rows();
    await registerLiveActivity(row.ticket, 'card-token');
    answer = 'gone';

    await startLiveActivities(card(), [phone.user]);

    await expect(rows()).resolves.toEqual([]);
  });

  it('starts again once iOS has ended the old card after eight hours', async () => {
    const phone = await iPhone();
    await startLiveActivities(card(), [phone.user]);
    await LiveActivityModel.updateMany({}, { $set: { started_at: new Date(Date.now() - 9 * HOUR) } });

    await expect(startLiveActivities(card(), [phone.user])).resolves.toHaveLength(1);

    expect(apsOf(pushes[1]).event).toBe('start');
    await expect(rows()).resolves.toHaveLength(1);
  });

  it('never throws: a failure is logged and nobody counts as carded', async () => {
    const phone = await iPhone();
    connector.mockRejectedValue(new Error('no key'));

    await expect(startLiveActivities(card(), [phone.user])).resolves.toEqual([]);

    expect(logError).toHaveBeenCalledWith('notification', 'liveActivityStart', expect.objectContaining({ key: 'venue-request:1' }));
  });
});

describe('ending a card', () => {
  const up = async (over: Partial<LiveCard> = {}, token: string | null = 'card-token') => {
    const phone = await iPhone();
    await startLiveActivities(card(over), [phone.user]);
    const row = await LiveActivityModel.findOne({ device_token: phone.device }).lean();
    if (token) await registerLiveActivity(row!.ticket, token);
    pushes = [];
    connector.mockClear();
    return { ...phone, ticket: row!.ticket };
  };

  it('ends the card on the phone at once and marks it closed', async () => {
    const phone = await up();

    await endLiveActivitiesOf('venue-request:1', [phone.user]);

    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ token: 'card-token', type: 'liveactivity' });
    const aps = apsOf(pushes[0]);
    expect(aps.event).toBe('end');
    expect(aps['dismissal-date']).toBeLessThan(aps.timestamp);
    await expect(rows()).resolves.toMatchObject([{ closed: true }]);
  });

  it('ends a card whose token arrives after it was closed', async () => {
    const phone = await up({}, null);
    await endLiveActivitiesOf('venue-request:1', [phone.user]);
    expect(connector).not.toHaveBeenCalled();

    await expect(registerLiveActivity(phone.ticket, 'late-token')).resolves.toBe(false);

    expect(apsOf(pushes[0]).event).toBe('end');
    expect(pushes[0].token).toBe('late-token');
  });

  it('does nothing when there is no open card', async () => {
    await endLiveActivitiesOf('venue-request:1', [new Types.ObjectId().toString()]);

    expect(connector).not.toHaveBeenCalled();
  });

  it('still closes the card while the APNs key is not configured', async () => {
    const phone = await up();
    connector.mockResolvedValue(null);

    await endLiveActivitiesOf('venue-request:1', [phone.user]);

    expect(pushes).toEqual([]);
    await expect(rows()).resolves.toMatchObject([{ closed: true }]);
  });

  it('ends only the cards that have run out', async () => {
    await up({ key: 'timed-offer:1', until: new Date(Date.now() + HOUR) }, 'first');
    await up({ key: 'timed-offer:2', until: new Date(Date.now() + 5 * HOUR) }, 'second');

    await endExpiredLiveActivities();
    expect(pushes).toEqual([]);

    await endExpiredLiveActivities(new Date(Date.now() + 2 * HOUR));

    expect(pushes.map((push) => push.token)).toEqual(['first']);
  });

  it('never throws: a failure is logged', async () => {
    const phone = await up();
    connector.mockRejectedValue(new Error('no key'));

    await expect(endLiveActivitiesOf('venue-request:1', [phone.user])).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledWith('notification', 'liveActivityEnd', expect.anything());
  });
});

describe('registerLiveActivity', () => {
  it('refuses an empty or oversized value and a ticket nobody was sent', async () => {
    await expect(registerLiveActivity('', 'token')).resolves.toBe(false);
    await expect(registerLiveActivity('ticket', '  ')).resolves.toBe(false);
    await expect(registerLiveActivity('ticket', 'a'.repeat(401))).resolves.toBe(false);
    await expect(registerLiveActivity('unknown-ticket', 'token')).resolves.toBe(false);
    expect(pushes).toEqual([]);
  });

  it('keeps the token of an open card and ends one whose deadline has passed', async () => {
    const phone = await iPhone();
    await startLiveActivities(card(), [phone.user]);
    const [row] = await rows();

    await expect(registerLiveActivity(row.ticket, ' card-token ')).resolves.toBe(true);
    await expect(rows()).resolves.toMatchObject([{ token: 'card-token' }]);

    await LiveActivityModel.updateMany({}, { $set: { until: new Date(Date.now() - 1000) } });
    await expect(registerLiveActivity(row.ticket, 'card-token')).resolves.toBe(false);
    expect(apsOf(pushes[pushes.length - 1]).event).toBe('end');
  });
});
