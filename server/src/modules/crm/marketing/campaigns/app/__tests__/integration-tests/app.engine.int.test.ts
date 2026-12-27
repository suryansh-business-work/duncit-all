const sendNotification = jest.fn();
const setVapidDetails = jest.fn();
jest.mock('web-push', () => ({
  __esModule: true,
  default: {
    generateVAPIDKeys: () => ({ publicKey: 'public', privateKey: 'private' }),
    setVapidDetails: (...args: unknown[]) => setVapidDetails(...args),
    sendNotification: (...args: unknown[]) => sendNotification(...args),
  },
}));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } } }));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { ExpoPushTokenModel, NotificationModel, PushKeyModel, PushSubscriptionModel, UserNotificationModel } from '@modules/engagement/notification/notification.model';
import { notificationEvents } from '@modules/engagement/notification/notification.events';
import { setPromotionalPush } from '@modules/content/marketingConsent/pushPreference.service';
import { UserModel } from '@modules/access/user/user.model';
import { CampaignEventModel } from '../../../campaignEvent.model';
import { INTERRUPTED } from '../../../campaignEngine';
import { cancelMessages, pauseMessages, resumeMessages } from '../../../campaignMessages';
import { CampaignSettingsModel } from '../../../campaignSettings.model';
import { forgetCampaignSettings, updateCampaignSettings } from '../../../campaignSettings.service';
import { runAppTick } from '../../../campaignTick';
import { events, member, memberList } from '../../../__tests__/helpers';
import { audienceListService } from '../../../../audienceList.service';
import { AppCampaignModel } from '../../appCampaign.model';
import { AppRecipientModel } from '../../appCampaignRecipient.model';
import { appEngine, sendNotifications } from '../../app.engine';
import { retryNotification } from '../../app.service';
import { browser, campaignOf, expo, inboxOf, launch, phone, rowOf, rowsOf, written } from '../helpers';

/**
 * A notification campaign, from the click that launches it to the last person:
 * who it reaches and on which of their devices, who it leaves out, and that
 * nothing — a pause, a restart, a second process, a refusal — makes it reach
 * anybody twice.
 */

let pushes: ReturnType<typeof expo>;

beforeEach(() => {
  pushes = expo();
  sendNotification.mockResolvedValue(undefined);
});

afterEach(async () => {
  pushes.restore();
  jest.restoreAllMocks();
  forgetCampaignSettings();
  await CampaignSettingsModel.deleteMany({});
});

const always = { quiet_enabled: true, quiet_from: '00:00', quiet_to: '23:59' };
const perMinute = (app_per_minute: number) => updateCampaignSettings({ app_per_minute });

/** Accounts written as they are stored, for the suites that need many. */
async function crowd(size: number) {
  const ids = Array.from({ length: size }, () => new Types.ObjectId());
  await UserModel.collection.insertMany(ids.map((_id, i) => ({ _id, auth: { email: `c${i}-${String(_id)}@x.com` }, profile: { first_name: `C${i}` }, metadata: { status: 'ACTIVE', role_keys: ['USER'], deleted_at: null } })) as never);
  await ExpoPushTokenModel.insertMany(ids.map((user_id) => ({ user_id, token: `T-${String(user_id)}`, platform: 'android' })));
  return ids;
}

describe('who a notification reaches', () => {
  it('signs what it sends to browsers with the keys they subscribed with', async () => {
    await PushKeyModel.create({ key: 'default', publicKey: 'kept-public', privateKey: 'kept-private', subject: 'mailto:kept@duncit.test' });
    const asha = await member({ first_name: 'Asha' });
    await browser(asha);
    const id = await launch(written({ devices: ['WEB'] }));
    await runAppTick();
    expect(setVapidDetails).toHaveBeenCalledWith('mailto:kept@duncit.test', 'kept-public', 'kept-private');
    expect(await rowOf(id, asha)).toMatchObject({ push_devices: ['WEB'] });
  });

  it('puts it in the inbox of whoever switched offers off, and pushes to nobody but the others', async () => {
    const asha = await member({ first_name: 'Asha' });
    const bilal = await member({ first_name: 'Bilal' });
    await phone(asha);
    await phone(bilal);
    await setPromotionalPush(String(asha._id), false);
    const id = await launch(written());
    await runAppTick();
    expect((await rowsOf(id)).map((row) => [row.name, row.status, row.push_devices])).toEqual([
      ['Asha', 'SENT', []],
      ['Bilal', 'SENT', ['ANDROID']],
    ]);
    expect(pushes.pushed.map((push) => push.to)).toEqual([`ExponentPushToken[${String(bilal._id)}-android]`]);
    expect(await inboxOf(asha)).toHaveLength(1);
  });

  it('reaches accounts on the chosen devices, and only those devices are pushed to', async () => {
    const asha = await member({ first_name: 'Asha' });
    const bilal = await member({ first_name: 'Bilal' });
    const chitra = await member({ first_name: 'Chitra' });
    const dev = await member({ first_name: 'Dev', platforms: ['ANDROID'] });
    await phone(asha, 'android');
    await phone(asha, 'ios', 'asha-ipad');
    await phone(bilal, 'ios');
    await browser(chitra);
    const heard: string[] = [];
    notificationEvents.once(`notify:${String(dev._id)}`, (event: { kind: string }) => heard.push(event.kind));

    const id = await launch(written({ devices: ['ANDROID', 'WEB'] }));
    await runAppTick();

    const rows = await rowsOf(id);
    expect(rows.map((row) => [row.name, row.status, row.reason_code, row.push_devices])).toEqual([
      ['Asha', 'SENT', '', ['ANDROID']],
      ['Bilal', 'SKIPPED', 'NO_DEVICE', []],
      ['Chitra', 'SENT', '', ['WEB']],
      // Uses Android, and has no push there: it waits in the inbox.
      ['Dev', 'SENT', '', []],
    ]);
    expect(pushes.pushed.map((push) => push.to)).toEqual([`ExponentPushToken[${String(asha._id)}-android]`]);
    expect(sendNotification).toHaveBeenCalledTimes(1);
    expect(heard).toEqual(['new']);
    expect(await inboxOf(bilal)).toEqual([]);

    expect(await campaignOf(id)).toMatchObject({
      status: 'SENT',
      error: null,
      recipient_count: 3,
      sent_count: 3,
      skipped_count: 1,
      failed_count: 0,
      delivered_count: 2,
      push_delivered: 2,
      push_failed: 0,
      check: { total: 4, reachable: 3, skips: [{ reason: 'NO_DEVICE', count: 1 }] },
    });
    expect((await events(id)).map((event) => [event.kind, event.platform, event.source])).toEqual(expect.arrayContaining([['DELIVERED', 'ANDROID', 'APP'], ['DELIVERED', 'WEB', 'APP']]));
    // Not once has the campaign’s link been changed for it.
    expect(pushes.pushed[0].data).toMatchObject({ link: '/pod-ideas', campaign_id: id });
    expect(JSON.parse(sendNotification.mock.calls[0][1])).toMatchObject({ link: '/pod-ideas', campaign_id: id, title: 'Pods this weekend' });
  });

  it('writes one notification for the whole campaign, and an inbox row per person that says which campaign it is', async () => {
    const asha = await member({ first_name: 'Asha', platforms: ['IOS'] });
    const bilal = await member({ first_name: 'Bilal', platforms: ['IOS'] });
    const list = await memberList('Pune');
    const id = await launch(written({ devices: ['IOS'], audience: { kind: 'LIST', list_id: list.id }, notification: { title: 'New', body: 'Today', image_url: 'https://x.test/a.png' } }));
    await runAppTick();

    const [notice, ...others] = await NotificationModel.find().lean();
    expect(others).toEqual([]);
    expect(notice).toMatchObject({ title: 'New', body: 'Today', image_url: 'https://x.test/a.png', link_url: null, scope: 'AUDIENCE_LIST', campaign_id: id, devices: ['IOS'], silent: false, target_user_ids: [] });
    expect(String(notice.audience_list_id)).toBe(list.id);
    expect(String((await campaignOf(id)).refs.notification_id)).toBe(String(notice._id));
    for (const person of [asha, bilal]) {
      const [row] = await inboxOf(person);
      expect(row).toMatchObject({ campaign_id: id, devices: ['IOS'], read_at: null });
    }
  });

  it('limits no inbox when every device was chosen', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await launch(written());
    await runAppTick();
    const [row] = await inboxOf(asha);
    expect(row.campaign_id).toBe(id);
    expect(row.devices).toBeUndefined();
    expect(await NotificationModel.findOne({ campaign_id: id }).lean()).toMatchObject({ scope: 'GLOBAL', audience_list_id: null });
  });

  it('pushes to a phone that never said which kind it is only when both kinds are chosen', async () => {
    const asha = await member({ first_name: 'Asha', platforms: ['ANDROID'] });
    await phone(asha, null, 'nameless');
    const one = await launch(written({ devices: ['ANDROID'] }));
    await runAppTick();
    expect(pushes.pushed).toEqual([]);
    expect(await rowOf(one, asha)).toMatchObject({ status: 'SENT', push_devices: [], delivered_at: null, reason: '' });

    const both = await launch(written({ devices: ['ANDROID', 'IOS'] }));
    await runAppTick();
    expect(pushes.pushed.map((push) => push.to)).toEqual(['nameless']);
    const row = await rowOf(both, asha);
    expect(row?.delivered_at).not.toBeNull();
    expect(row?.push_devices).toEqual([]);
    expect((await events(both)).map((event) => [event.kind, event.platform])).toEqual([['DELIVERED', '']]);
  });

  it('says a push was refused, forgets a device that is gone, and still leaves it in the inbox', async () => {
    const asha = await member({ first_name: 'Asha' });
    const bilal = await member({ first_name: 'Bilal' });
    await phone(asha, 'android', 'gone');
    await browser(bilal, 'https://push.test/gone');
    pushes.restore();
    pushes = expo(() => ({ status: 'error', details: { error: 'DeviceNotRegistered' } }));
    sendNotification.mockRejectedValue({ statusCode: 410 });

    const id = await launch(written());
    await runAppTick();

    for (const person of [asha, bilal]) {
      expect(await rowOf(id, person)).toMatchObject({ status: 'SENT', push_devices: [], delivered_at: null, reason: 'The push was refused. It is in their inbox.' });
      expect(await inboxOf(person)).toHaveLength(1);
    }
    expect(await campaignOf(id)).toMatchObject({ status: 'SENT', push_delivered: 0, push_failed: 2, delivered_count: 0 });
    expect(await NotificationModel.findOne({ campaign_id: id }).lean()).toMatchObject({ delivered_count: 0, failed_count: 2 });
    expect(await PushSubscriptionModel.countDocuments()).toBe(0);
    expect(await ExpoPushTokenModel.countDocuments()).toBe(0);
  });

  it('says nothing went wrong when the push service never answered', async () => {
    const asha = await member({ first_name: 'Asha' });
    await phone(asha);
    pushes.fetch.mockResolvedValueOnce({ json: async () => ({ errors: ['busy'] }) } as never);
    const id = await launch(written());
    await runAppTick();
    expect(await rowOf(id, asha)).toMatchObject({ status: 'SENT', reason: '', delivered_at: null });
  });
});

describe('when it goes out', () => {
  it('waits for its time', async () => {
    await member({ first_name: 'Asha' });
    const at = new Date(Date.now() + 60 * 60_000);
    const id = await launch(written(), at);
    await runAppTick();
    expect(await campaignOf(id)).toMatchObject({ status: 'SCHEDULED', scheduled_at: at, started_at: null });
    expect(await rowsOf(id)).toEqual([]);

    await runAppTick(new Date(at.getTime() + 1_000));
    expect(await campaignOf(id)).toMatchObject({ status: 'SENT', sent_count: 1 });
  });

  it('is held by quiet hours, and goes out after them', async () => {
    const asha = await member({ first_name: 'Asha' });
    await phone(asha);
    await updateCampaignSettings(always);
    const id = await launch(written());
    await runAppTick(new Date('2026-11-30T12:00:00.000Z'));
    const held = await campaignOf(id);
    expect(held).toMatchObject({ status: 'SENDING', hold_reason: 'QUIET_HOURS', sent_count: 0 });
    expect(held.hold_until).not.toBeNull();
    expect(pushes.pushed).toEqual([]);
    expect(await inboxOf(asha)).toEqual([]);

    await updateCampaignSettings({ quiet_enabled: false });
    await runAppTick();
    expect(await campaignOf(id)).toMatchObject({ status: 'SENT', hold_until: null, hold_reason: '' });
    expect(pushes.pushed).toHaveLength(1);
  });

  it('is not held when it may ignore them, or when it makes no sound', async () => {
    const asha = await member({ first_name: 'Asha' });
    await phone(asha);
    await updateCampaignSettings(always);
    const loud = await launch(written({ ignore_quiet: true }));
    const silent = await launch(written({ notification: { title: 'New', body: 'Today', silent: true } }));
    await runAppTick(new Date('2026-11-30T12:00:00.000Z'));
    expect((await campaignOf(loud)).status).toBe('SENT');
    expect((await campaignOf(silent)).status).toBe('SENT');
    // The silent one is in the inbox and nowhere else.
    expect(pushes.pushed).toHaveLength(1);
    expect(await inboxOf(asha)).toHaveLength(2);
    expect(await campaignOf(silent)).toMatchObject({ push_delivered: 0, delivered_count: 0, sent_count: 1 });
  });

  it('sends no more in a tick than the settings allow, shared between the campaigns', async () => {
    await crowd(5);
    await perMinute(12);
    const first = await launch(written());
    const second = await launch(written());
    await runAppTick();
    expect((await campaignOf(first)).sent_count).toBe(1);
    expect((await campaignOf(second)).sent_count).toBe(1);
  });

  it('does nothing when nothing is going out', async () => {
    await sendNotifications(10_000);
    expect(pushes.fetch).not.toHaveBeenCalled();
  });
});

describe('what cannot make it reach anybody twice', () => {
  it('stops within a hundred people of a pause, and carries on with whoever is left', async () => {
    await crowd(150);
    await perMinute(6_000);
    const id = await launch(written());
    pushes.fetch.mockImplementationOnce(async (_url: string, init: { body: string }) => {
      const chunk = JSON.parse(init.body);
      pushes.pushed.push(...chunk);
      await pauseMessages(appEngine, id);
      return { json: async () => ({ data: chunk.map(() => ({ status: 'ok' })) }) };
    });
    await runAppTick();
    expect(await campaignOf(id)).toMatchObject({ status: 'PAUSED', sent_count: 100 });

    await runAppTick();
    expect(pushes.pushed).toHaveLength(100);

    await resumeMessages(appEngine, id);
    await runAppTick();
    expect(await campaignOf(id)).toMatchObject({ status: 'SENT', sent_count: 150, delivered_count: 150 });
    expect(new Set(pushes.pushed.map((push) => push.to)).size).toBe(150);
    expect(pushes.pushed).toHaveLength(150);
  });

  it('is claimed once by two processes at the same time', async () => {
    await crowd(120);
    await perMinute(6_000);
    const id = await launch(written());
    await runAppTick(new Date(0));
    await AppCampaignModel.updateOne({ campaign_id: id }, { $set: { status: 'SENDING' } });
    await AppRecipientModel.updateMany({ campaign_id: id }, { $set: { status: 'PENDING', claim: '' } });
    pushes.pushed.length = 0;

    await Promise.all([sendNotifications(10_000), sendNotifications(10_000)]);
    await sendNotifications(10_000);
    expect(pushes.pushed).toHaveLength(120);
    expect(new Set(pushes.pushed.map((push) => push.to)).size).toBe(120);
    expect((await rowsOf(id)).every((row) => row.status === 'SENT')).toBe(true);
  });

  it('leaves alone whoever was being sent to when a process went away, and a retry too', async () => {
    const asha = await member({ first_name: 'Asha' });
    const bilal = await member({ first_name: 'Bilal' });
    const id = await launch(written());
    await perMinute(6);
    await runAppTick();
    const first = (await rowsOf(id)).find((row) => row.status === 'SENT');
    const other = first?.name === 'Asha' ? bilal : asha;
    await AppRecipientModel.updateOne({ campaign_id: id, slot: String(other._id) }, { $set: { status: 'SENDING', claim: 'lost', claimed_at: new Date(Date.now() - 11 * 60_000) } });

    await runAppTick();
    expect(await rowOf(id, other)).toMatchObject({ status: 'FAILED', reason: INTERRUPTED });
    expect(await campaignOf(id)).toMatchObject({ status: 'SENT', sent_count: 1, failed_count: 1 });
    await expect(retryNotification(id)).rejects.toThrow('There is nobody left to try again');
  });

  it('finds the rows an attempt that was cut off already wrote', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await launch(written());
    await AppRecipientModel.create({ campaign_id: id, channel: 'NOTIFICATION', slot: String(asha._id), person_type: 'USER', person_id: asha._id, user_id: asha._id, name: 'Asha', status: 'PENDING' });
    await runAppTick();
    expect(await rowsOf(id)).toHaveLength(1);
    expect(await campaignOf(id)).toMatchObject({ status: 'SENT', sent_count: 1 });
  });

  it('stops for good when it is called off, and whoever was left is never reached', async () => {
    await crowd(3);
    await perMinute(6);
    const id = await launch(written());
    await runAppTick();
    await cancelMessages(appEngine, id);
    await runAppTick();
    expect(await campaignOf(id)).toMatchObject({ status: 'CANCELLED', sent_count: 1, skipped_count: 2 });
    expect((await rowsOf(id)).filter((row) => row.reason_code === 'CANCELLED')).toHaveLength(2);
    expect(pushes.pushed).toHaveLength(1);
  });
});

describe('when something goes wrong', () => {
  it('tries each person of a batch on their own, so one that cannot be written to keeps it from nobody', async () => {
    const asha = await member({ first_name: 'Asha' });
    const bilal = await member({ first_name: 'Bilal' });
    const quiet = await member({ first_name: 'Quiet' });
    await phone(asha);
    await phone(bilal);
    const real = UserNotificationModel.bulkWrite.bind(UserNotificationModel);
    jest.spyOn(UserNotificationModel, 'bulkWrite').mockImplementation(async (ops: never) => {
      if (JSON.stringify(ops).includes(String(asha._id))) throw new Error('no room');
      return real(ops) as never;
    });

    const id = await launch(written());
    await runAppTick();
    expect(await rowOf(id, asha)).toMatchObject({ status: 'FAILED', reason: 'no room' });
    expect(await rowOf(id, bilal)).toMatchObject({ status: 'SENT', push_devices: ['ANDROID'], attempts: 1 });
    expect((await rowOf(id, bilal))?.delivered_at).not.toBeNull();
    // Has nothing to push to, and has it in the inbox.
    expect(await rowOf(id, quiet)).toMatchObject({ status: 'SENT', push_devices: [], delivered_at: null });
    expect(await campaignOf(id)).toMatchObject({ status: 'SENT', sent_count: 2, failed_count: 1, push_delivered: 1 });
    // Asha was not pushed to for a notification she does not have.
    expect(pushes.pushed).toHaveLength(1);

    jest.restoreAllMocks();
    await retryNotification(id);
    expect(await campaignOf(id)).toMatchObject({ status: 'SENDING', failed_count: 0, error: null, sent_at: null });
    await runAppTick();
    expect(await rowOf(id, asha)).toMatchObject({ status: 'SENT', push_devices: ['ANDROID'], attempts: 2 });
    expect(pushes.pushed).toHaveLength(2);
  });

  it('pushes to nobody when their devices cannot be read, not even to the browsers it could read', async () => {
    const asha = await member({ first_name: 'Asha' });
    await phone(asha);
    await browser(asha);
    // Prepared, and held: the plan reads the devices too, and only the send is to be cut off.
    await updateCampaignSettings(always);
    const id = await launch(written());
    await runAppTick();
    await updateCampaignSettings({ quiet_enabled: false });
    jest.spyOn(ExpoPushTokenModel, 'find').mockImplementation(() => {
      throw new Error('phones are away');
    });
    await runAppTick();
    expect(await rowOf(id, asha)).toMatchObject({ status: 'FAILED', reason: 'phones are away' });
    expect(sendNotification).not.toHaveBeenCalled();

    jest.restoreAllMocks();
    await retryNotification(id);
    await runAppTick();
    expect(await rowOf(id, asha)).toMatchObject({ status: 'SENT', push_devices: ['WEB', 'ANDROID'] });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    expect(await inboxOf(asha)).toHaveLength(1);
  });

  it('is sent all the same when its figures cannot be kept', async () => {
    const asha = await member({ first_name: 'Asha' });
    await phone(asha);
    jest.spyOn(CampaignEventModel, 'insertMany').mockRejectedValue(new Error('events are away') as never);
    const id = await launch(written());
    await runAppTick();
    expect(await rowOf(id, asha)).toMatchObject({ status: 'SENT', push_devices: ['ANDROID'] });
    expect(logs.server.error).toHaveBeenCalledWith('campaigns', 'appFigures', expect.objectContaining({ campaign_id: id }));
  });

  it('is called off when somebody deletes the notification itself', async () => {
    const ids = await crowd(3);
    await perMinute(6);
    const id = await launch(written());
    await runAppTick();
    await NotificationModel.deleteOne({ campaign_id: id });
    await runAppTick();
    expect(await campaignOf(id)).toMatchObject({ status: 'CANCELLED', error: 'Its notification was deleted', sent_count: 1, skipped_count: 2 });
    expect(ids).toHaveLength(3);
  });

  it('fails the people of a batch when the notification goes while each is tried on their own', async () => {
    const asha = await member({ first_name: 'Asha' });
    jest.spyOn(UserNotificationModel, 'bulkWrite').mockImplementation(async () => {
      await NotificationModel.deleteMany({});
      throw new Error('cut off');
    });
    const id = await launch(written());
    await runAppTick();
    expect(await rowOf(id, asha)).toMatchObject({ status: 'FAILED', reason: 'Its notification was deleted' });
    expect((await campaignOf(id)).status).toBe('FAILED');
  });

  it('fails with the reason when its list is gone by the time it starts', async () => {
    await member({ first_name: 'Asha' });
    const list = await memberList('Pune');
    const id = await launch(written({ audience: { kind: 'LIST', list_id: list.id } }));
    await audienceListService.remove(list.id);
    await runAppTick();
    expect(await campaignOf(id)).toMatchObject({ status: 'FAILED', error: 'Audience list not found' });
  });

  it('fails when there is nothing for it to say', async () => {
    await member({ first_name: 'Asha' });
    const id = await launch(written());
    await AppCampaignModel.updateOne({ campaign_id: id }, { $set: { 'content.notification': null } });
    await runAppTick();
    expect(await campaignOf(id)).toMatchObject({ status: 'FAILED', error: 'It has nothing to show' });
  });

  it('keeps one that cannot be sent from stopping the others', async () => {
    const asha = await member({ first_name: 'Asha' });
    await perMinute(60);
    const broken = await launch(written());
    const fine = await launch(written());
    jest.spyOn(AppRecipientModel, 'countDocuments').mockImplementationOnce(() => {
      throw new Error('rows are away');
    });
    await runAppTick();
    expect(logs.server.error).toHaveBeenCalledWith('campaigns', 'appSend', expect.objectContaining({ campaign_id: broken }));
    expect((await campaignOf(fine)).status).toBe('SENT');
    expect(await inboxOf(asha)).toHaveLength(2);

    await runAppTick();
    expect((await campaignOf(broken)).status).toBe('SENT');
  });
});
