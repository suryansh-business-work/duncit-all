/**
 * The countdown push every feature shares: what it puts on the wire, which
 * app's phones get it, and that nothing is sent once the deadline has passed.
 */
jest.mock('../../push.apns', () => ({ apnsConnector: jest.fn(), apnsSender: jest.fn(async () => null) }));

import { Types } from 'mongoose';
import { LiveActivityModel } from '../../liveActivity.model';
import { sendCountdownPush, pushCountdownCancel } from '../../notification.countdown';
import { notificationService } from '../../notification.service';
import { apnsConnector } from '../../push.apns';

const originalFetch = global.fetch;
let fetchMock: jest.Mock;

beforeEach(() => {
  fetchMock = jest.fn().mockResolvedValue({ json: async () => ({ data: [{ status: 'ok' }] }) });
  global.fetch = fetchMock as never;
});

afterEach(() => {
  global.fetch = originalFetch;
});

const wire = () => fetchMock.mock.calls.flatMap(([, init]) => JSON.parse(init.body));
const inAnHour = () => new Date(Date.now() + 3_600_000);
const notice = { key: 'loyalty-offer:1', title: '10% off', body: 'Book by 6 PM', linkUrl: '/coupons' };

async function phones() {
  const user = new Types.ObjectId().toString();
  await notificationService.saveExpoPushToken(user, 'ExponentPushToken[member]', 'android', null, true);
  await notificationService.saveExpoPushToken(user, 'ExponentPushToken[ios]', 'ios', 'DUNCIT');
  await notificationService.saveExpoPushToken(user, 'ExponentPushToken[studio]', 'android', 'VENUE', true);
  return user;
}

describe('sendCountdownPush', () => {
  it('puts the deadline, the red-from moment, the link and the key on the wire for every app', async () => {
    const user = await phones();
    const deadline = inAnHour();
    const urgentAt = new Date(deadline.getTime() - 600_000);

    const outcomes = await sendCountdownPush({ ...notice, deadline, urgentAt }, [user]);

    expect(outcomes).toHaveLength(3);
    expect(wire()).toHaveLength(3);
    expect(wire()[0]).toMatchObject({
      title: '10% off',
      body: 'Book by 6 PM',
      priority: 'high',
      tag: 'loyalty-offer:1',
      data: {
        link: '/coupons',
        tag: 'loyalty-offer:1',
        countdown_until: deadline.getTime(),
        countdown_urgent_at: urgentAt.getTime(),
      },
    });
  });

  it("keeps to one app's phones when one is named, and sends 0 for a timer that never turns red", async () => {
    const user = await phones();

    await sendCountdownPush({ ...notice, deadline: inAnHour(), app: 'DUNCIT' }, [user]);

    expect(wire().map((message) => message.to).sort()).toEqual(['ExponentPushToken[ios]', 'ExponentPushToken[member]']);
    expect(wire()[0].data.countdown_urgent_at).toBe(0);
  });

  it('sends nothing for a deadline that has passed', async () => {
    const user = await phones();

    await expect(sendCountdownPush({ ...notice, deadline: new Date(Date.now() - 1) }, [user])).resolves.toEqual([]);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('takes it down by the same key', async () => {
    const user = await phones();

    await pushCountdownCancel('loyalty-offer:1', [user]);

    expect(wire().map((message) => message.data)).toEqual([
      { countdown_cancel: 'loyalty-offer:1' },
      { countdown_cancel: 'loyalty-offer:1' },
    ]);
  });

  it('gives an iPhone that can show one a Live Activity in place of the notification, and ends it on cancel', async () => {
    const send = jest.fn(async () => 'ok' as const);
    (apnsConnector as jest.Mock).mockResolvedValue(() => ({ send, close: jest.fn() }));
    const user = await phones();
    await notificationService.saveExpoPushToken(user, 'ExponentPushToken[live]', 'ios', 'DUNCIT', false, 'device-live', 'start-live');

    const outcomes = await sendCountdownPush({ ...notice, deadline: inAnHour(), app: 'DUNCIT' }, [user]);

    // The two phones without a card are pushed as before; the carded one is only counted.
    expect(wire().map((message) => message.to).sort()).toEqual(['ExponentPushToken[ios]', 'ExponentPushToken[member]']);
    expect(outcomes).toHaveLength(3);
    expect(outcomes).toContainEqual({ user_id: user, device: 'IOS', accepted: true });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ token: 'start-live', type: 'liveactivity' }));

    await pushCountdownCancel('loyalty-offer:1', [user]);

    await expect(LiveActivityModel.find().lean()).resolves.toMatchObject([{ closed: true }]);
  });
});
