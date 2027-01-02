import { Types } from 'mongoose';
import { notificationService } from '../../notification.service';
import { ExpoPushTokenModel } from '../../notification.model';
import { pushCountdownCancel, pushToPhones } from '../../notification.push';
import * as directPush from '../../push.direct';
import { UserModel } from '@modules/access/user/user.model';

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

describe('notification expo push', () => {
  it('saves an Expo token (upsert/rebind) for the user', async () => {
    const a = new Types.ObjectId().toString();
    const b = new Types.ObjectId().toString();
    await notificationService.saveExpoPushToken(a, 'ExponentPushToken[abc]', 'android');
    // Same token re-registered by another user rebinds it (one row).
    await notificationService.saveExpoPushToken(b, 'ExponentPushToken[abc]', 'ios');
    const rows = await ExpoPushTokenModel.find({ token: 'ExponentPushToken[abc]' });
    expect(rows).toHaveLength(1);
    expect(String(rows[0].user_id)).toBe(b);
    // A token saved without saying which app it is for counts as the member app's.
    expect(rows[0].app).toBeNull();

    // A build that says which app it is stamps the token with it, so a push about one app never reaches another.
    await notificationService.saveExpoPushToken(b, 'ExponentPushToken[abc]', 'ios', 'VENUE');
    expect((await ExpoPushTokenModel.findOne({ token: 'ExponentPushToken[abc]' }).lean())?.app).toBe('VENUE');

    await expect(notificationService.saveExpoPushToken(a, '  ')).rejects.toThrow(/required/i);
  });

  it('fans a USER notification out to the device via the Expo push API', async () => {
    const user = new Types.ObjectId();
    await UserModel.collection.insertOne({ _id: user, metadata: { status: 'ACTIVE' } } as never);
    await notificationService.saveExpoPushToken(user.toString(), 'ExponentPushToken[xyz]', 'android');

    const fetchMock = jest.fn().mockResolvedValue({ json: async () => ({ data: [{ status: 'ok' }] }) });
    global.fetch = fetchMock as never;

    const notif = await notificationService.create({
      title: 'Pod starting soon',
      body: 'Your pod begins in 30 minutes',
      scope: 'USER',
      target_user_ids: [user.toString()],
      silent: false,
    });

    expect(notif.delivered_count).toBe(1);
    const call = fetchMock.mock.calls[0];
    expect(call[0]).toBe('https://exp.host/--/api/v2/push/send');
    expect(call[1].body).toContain('ExponentPushToken[xyz]');
  });

  it('skips push entirely for a silent notification', async () => {
    const user = new Types.ObjectId();
    await UserModel.collection.insertOne({ _id: user, metadata: { status: 'ACTIVE' } } as never);
    await notificationService.saveExpoPushToken(user.toString(), 'ExponentPushToken[silent]', 'ios');

    const fetchMock = jest.fn();
    global.fetch = fetchMock as never;

    const notif = await notificationService.create({
      title: 'Quiet update',
      body: 'No buzz',
      scope: 'USER',
      target_user_ids: [user.toString()],
      silent: true,
    });
    expect(notif.delivered_count).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('records whether a build draws the countdown, and an older build registering again clears it', async () => {
    const user = new Types.ObjectId().toString();
    const stored = async () => (await ExpoPushTokenModel.findOne({ token: 'ExponentPushToken[cd]' }).lean())?.countdown;

    await notificationService.saveExpoPushToken(user, 'ExponentPushToken[cd]', 'android', null, true);
    expect(await stored()).toBe(true);
    await notificationService.saveExpoPushToken(user, 'ExponentPushToken[cd]', 'android');
    expect(await stored()).toBe(false);
  });

  it('sends the countdown values and high priority beside an ordinary notification', async () => {
    const user = new Types.ObjectId().toString();
    await notificationService.saveExpoPushToken(user, 'ExponentPushToken[live]', 'android');
    const fetchMock = jest.fn().mockResolvedValue({ json: async () => ({ data: [{ status: 'ok' }] }) });
    global.fetch = fetchMock as never;

    await pushToPhones(
      { _id: 'slot-1', title: 'New booking request', body: 'Answer by 6 PM', tag: 'venue-request:slot-1', urgent: true, data: { countdown_until: 123 } },
      [user]
    );

    const [message] = JSON.parse(fetchMock.mock.calls[0][1].body);
    // Title and body stay, so a build that draws no countdown still shows the deadline.
    expect(message).toMatchObject({
      title: 'New booking request',
      body: 'Answer by 6 PM',
      priority: 'high',
      data: { id: 'slot-1', tag: 'venue-request:slot-1', countdown_until: 123 },
    });
  });

  it('takes a countdown down only on builds that said they draw one, with a push that shows nothing', async () => {
    const user = new Types.ObjectId().toString();
    await notificationService.saveExpoPushToken(user, 'ExponentPushToken[new]', 'android', null, true);
    await notificationService.saveExpoPushToken(user, 'ExponentPushToken[old]', 'android');
    const fetchMock = jest.fn().mockResolvedValue({ json: async () => ({ data: [{ status: 'ok' }] }) });
    global.fetch = fetchMock as never;

    await pushCountdownCancel('venue-request:slot-1', [user]);

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual([
      { to: 'ExponentPushToken[new]', priority: 'high', data: { countdown_cancel: 'venue-request:slot-1' } },
    ]);
  });

  it('sends nothing when no build of theirs draws a countdown', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as never;
    await pushCountdownCancel('venue-request:slot-2', [new Types.ObjectId().toString()]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('phones with their own device token', () => {
  const sent = () => {
    const fetchMock = jest.fn().mockResolvedValue({ json: async () => ({ data: [{ status: 'ok' }] }) });
    global.fetch = fetchMock as never;
    return fetchMock;
  };

  it('files one row per phone, whichever token it was first filed under', async () => {
    const user = new Types.ObjectId().toString();
    await notificationService.saveExpoPushToken(user, 'device-1', 'android', null, true, 'device-1');
    await notificationService.saveExpoPushToken(user, 'ExponentPushToken[one]', 'android', null, true, ' device-1 ');

    const rows = await ExpoPushTokenModel.find({ user_id: user }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ token: 'ExponentPushToken[one]', device_token: 'device-1' });
  });

  it('keeps using Expo while no FCM or APNs credential is configured, never with a bare device token', async () => {
    const user = new Types.ObjectId().toString();
    await notificationService.saveExpoPushToken(user, 'ExponentPushToken[both]', 'android', null, true, 'device-both');
    await notificationService.saveExpoPushToken(user, 'device-alone', 'ios', null, false, 'device-alone');
    const fetchMock = sent();

    const outcomes = await pushToPhones({ _id: 'n1', title: 'Hi', body: 'There' }, [user]);

    const to = JSON.parse(fetchMock.mock.calls[0][1].body).map((message: { to: string }) => message.to);
    expect(to).toEqual(['ExponentPushToken[both]']);
    expect(outcomes.map((o) => o.accepted).sort()).toEqual([null, true]);

    await pushCountdownCancel('venue-request:1', [user]);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual([
      { to: 'ExponentPushToken[both]', priority: 'high', data: { countdown_cancel: 'venue-request:1' } },
    ]);
  });

  it('does not also ask Expo about a phone FCM or APNs already answered for', async () => {
    const user = new Types.ObjectId().toString();
    await notificationService.saveExpoPushToken(user, 'ExponentPushToken[direct]', 'android', null, true, 'device-direct');
    const fetchMock = sent();
    const direct = jest.spyOn(directPush, 'sendDirect').mockResolvedValueOnce([true]);

    const outcomes = await pushToPhones({ _id: 'n2', title: 'Hi', body: 'There', tag: 'room:1' }, [user]);

    expect(outcomes).toEqual([{ user_id: user, device: 'ANDROID', accepted: true }]);
    expect(direct).toHaveBeenCalledWith(
      [expect.objectContaining({ device_token: 'device-direct' })],
      { title: 'Hi', body: 'There', tag: 'room:1', data: { id: 'n2', link: '/', tag: 'room:1' } }
    );
    expect(fetchMock).not.toHaveBeenCalled();
    direct.mockRestore();
  });
});
