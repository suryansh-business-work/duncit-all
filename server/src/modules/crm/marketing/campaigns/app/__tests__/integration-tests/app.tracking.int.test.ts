// First, as the server has it: the change log is on every model that is made after it.
import '@modules/platform/tableChangeLog/tableChangeLog.register';

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } } }));

import mongoose, { type Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { logs } from '@observability/log';
import { requestIdentity } from '@observability/requestIdentity';
import { AppPopupModel } from '@modules/engagement/appPopup/appPopup.model';
import { appPopupResolvers } from '@modules/engagement/appPopup/appPopup.resolver';
import { notificationResolvers } from '@modules/engagement/notification/notification.resolver';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { OfficialStatusModel } from '@modules/engagement/officialStatus/officialStatus.model';
import { officialStatusResolvers } from '@modules/engagement/officialStatus/officialStatus.resolver';
import { TableChangeLogModel } from '@modules/platform/tableChangeLog/tableChangeLog.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { runAppTick, runConversionTick } from '../../../campaignTick';
import { events, member } from '../../../__tests__/helpers';
import { AppRecipientModel } from '../../appCampaignRecipient.model';
import { campaignAppResolvers } from '../../app.resolver';
import type { AppEventInput } from '../../app.tracking';
import { campaignOf, expo, inboxOf, launch, phone, popup, rowOf, status, written } from '../helpers';

/**
 * What a member did with an app campaign: what their app reports, and what an
 * older app's calls say without reporting anything.
 */

type Person = { _id: Types.ObjectId };

const APPS = {
  WEB: { 'x-duncit-surface': 'MWEB' },
  ANDROID: { 'x-duncit-surface': 'NATIVE', 'x-duncit-platform': 'ANDROID' },
  // A build from before it said which it is.
  IOS: { 'x-duncit-surface': 'NATIVE', 'user-agent': 'Duncit/1 CFNetwork/1490 Darwin/23' },
  NONE: {},
} as const;

const ctxOf = (user: Person | null, on: keyof typeof APPS = 'ANDROID') =>
  ({ req: { headers: APPS[on] }, user: user ? { id: String(user._id), email: null, roles: ['USER'] } : null, device_id: null, noRedis: false, isClientGone: () => false }) as unknown as GraphQLContext;

/** A member's own request, as the server runs it. */
const as = <T>(user: Person, run: () => Promise<T>): Promise<T> => requestIdentity.run({ user: { id: String(user._id) }, surface: 'MWEB' }, run);

const report = (user: Person, input: AppEventInput, on: keyof typeof APPS = 'ANDROID') =>
  as(user, async () => campaignAppResolvers.Mutation.recordAppCampaignEvent({}, { input }, ctxOf(user, on)));

const popups = appPopupResolvers.Mutation.dismissAppPopup;
const watch = officialStatusResolvers.Mutation.recordOfficialStatusView;
const { markNotificationRead, markAllNotificationsRead } = notificationResolvers.Mutation;
const { myNotifications, myUnreadNotificationCount } = notificationResolvers.Query;

const kinds = async (id: string) => (await events(id)).map((event) => [event.kind, event.platform]);

async function started(input: Parameters<typeof launch>[0]): Promise<string> {
  const id = await launch(input);
  await runAppTick();
  return id;
}

let pushes: ReturnType<typeof expo>;
let asha: Person;

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(async () => {
  pushes = expo();
  asha = await member({ first_name: 'Asha' });
});
afterEach(() => {
  pushes.restore();
  jest.restoreAllMocks();
});

describe('what an app reports', () => {
  it('a popup that was seen, on the device it was seen on, once however often it is reported', async () => {
    const id = await started(popup());
    const seen = { channel: 'POPUP', campaign_id: id, kind: 'VIEWED' } as const;
    expect(await report(asha, seen, 'WEB')).toBe(true);
    expect(await report(asha, seen, 'WEB')).toBe(true);
    const row = await rowOf(id, asha);
    expect(row).toMatchObject({ open_count: 1, clicked_at: null, dismissed_at: null });
    expect(row?.opened_at).not.toBeNull();
    expect(row?.delivered_at).toEqual(row?.opened_at);
    expect(await campaignOf(id)).toMatchObject({ opened_count: 1, open_count: 1, delivered_count: 1 });
    expect(await kinds(id)).toEqual([['VIEWED', 'WEB']]);
  });

  it('a second look a while later, as a look and not as a person', async () => {
    const id = await started(popup());
    const seen = { channel: 'POPUP', campaign_id: id, kind: 'VIEWED' } as const;
    await report(asha, seen);
    await AppRecipientModel.updateOne({ campaign_id: id }, { $set: { last_opened_at: new Date(Date.now() - 31_000) } });
    await report(asha, seen, 'IOS');
    expect(await rowOf(id, asha)).toMatchObject({ open_count: 2 });
    expect(await campaignOf(id)).toMatchObject({ opened_count: 1, open_count: 2, delivered_count: 1 });
    expect(await kinds(id)).toEqual([['VIEWED', 'ANDROID'], ['VIEWED', 'IOS']]);
  });

  it('a button that was pressed, which is not closing it even though it closes', async () => {
    const id = await started(popup());
    const shown = await AppPopupModel.findOne().lean();
    expect(await report(asha, { channel: 'POPUP', campaign_id: id, kind: 'CLICKED', url: '/pod-ideas' })).toBe(true);
    await as(asha, () => popups({}, { id: String(shown?._id) }, ctxOf(asha)));
    const row = await rowOf(id, asha);
    expect(row).toMatchObject({ click_count: 1, dismissed_at: null });
    expect(row?.clicked_at).not.toBeNull();
    expect(row?.opened_at).not.toBeNull();
    expect(row?.last_clicked_at).toEqual(row?.clicked_at);
    expect(await campaignOf(id)).toMatchObject({ unique_click_count: 1, click_count: 1, opened_count: 1, delivered_count: 1, dismissed_count: 0 });
    const clicked = (await events(id)).find((event) => event.kind === 'CLICKED');
    expect(clicked).toMatchObject({ link_index: 0, url: '/pod-ideas', source: 'APP', person_type: 'USER', channel: 'POPUP' });
    expect(String(clicked?.recipient_id)).toBe(String(row?._id));
  });

  it('a link followed again, by the same person', async () => {
    const id = await started(status());
    const click = { channel: 'STATUS', campaign_id: id, kind: 'CLICKED', url: '/pod-ideas' } as const;
    await report(asha, click);
    await report(asha, click, 'WEB');
    expect(await rowOf(id, asha)).toMatchObject({ click_count: 2 });
    expect(await campaignOf(id)).toMatchObject({ unique_click_count: 1, click_count: 2, opened_count: 1 });
  });

  it('a popup that was closed', async () => {
    const id = await started(popup());
    const close = { channel: 'POPUP', campaign_id: id, kind: 'DISMISSED' } as const;
    expect(await report(asha, close)).toBe(true);
    expect(await report(asha, close)).toBe(true);
    expect((await rowOf(id, asha))?.dismissed_at).not.toBeNull();
    expect(await campaignOf(id)).toMatchObject({ dismissed_count: 1, opened_count: 1, open_count: 1 });
    expect(await kinds(id)).toEqual([['VIEWED', 'ANDROID'], ['DISMISSED', 'ANDROID']]);
  });

  it('a push that was tapped: its own link when it has one, and no more than opening it when it has none', async () => {
    const linked = await started(written());
    expect(await report(asha, { channel: 'NOTIFICATION', campaign_id: linked, kind: 'CLICKED' })).toBe(true);
    expect((await events(linked)).map((event) => [event.kind, event.url])).toEqual([['CLICKED', '/pod-ideas']]);

    const plain = await started(written({ notification: { title: 'New', body: 'Today' } }));
    expect(await report(asha, { channel: 'NOTIFICATION', campaign_id: plain, kind: 'CLICKED' })).toBe(true);
    expect(await kinds(plain)).toEqual([['OPENED', 'ANDROID']]);
    expect(await campaignOf(plain)).toMatchObject({ opened_count: 1, unique_click_count: 0 });
  });

  it('a link as it was typed, when the one members were given carries the campaign’s tags', async () => {
    const { getUrlConfigs } = jest.requireActual<typeof import('@config/url-configs')>('@config/url-configs');
    const { websiteUrl } = await getUrlConfigs();
    const typed = `${websiteUrl}/diwali`;
    const id = await started(written({ notification: { title: 'New', body: 'Today', link_url: typed } }));
    const [link] = (await campaignOf(id)).links;
    expect(link.url).toContain('utm_campaign=weekend-pods-');
    const click = { channel: 'NOTIFICATION', campaign_id: id, kind: 'CLICKED' } as const;
    expect(await report(asha, { ...click, url: link.url })).toBe(true);
    expect(await report(asha, { ...click, url: typed })).toBe(true);
    expect((await events(id)).map((event) => event.url)).toEqual([link.url, link.url]);
  });

  it('nothing that is not theirs to report: another’s campaign, no campaign, another kind of one, or a link it never had', async () => {
    const id = await started(popup());
    const stranger = await member({ first_name: 'Stranger' });
    const seen = { channel: 'POPUP', campaign_id: id, kind: 'VIEWED' } as const;
    expect(await report(stranger, seen)).toBe(false);
    expect(await report(asha, { ...seen, campaign_id: 'nothing' })).toBe(false);
    expect(await report(asha, { ...seen, channel: 'STATUS' })).toBe(false);
    expect(await report(asha, { ...seen, kind: 'CLICKED', url: 'https://elsewhere.test' })).toBe(false);
    const plain = await started(popup({ popup: { image_url: 'https://x.test/p.jpg' } }));
    expect(await report(asha, { ...seen, campaign_id: plain, kind: 'CLICKED', url: '/pod-ideas' })).toBe(false);
    for (const one of [id, plain]) expect(await events(one)).toEqual([]);
    expect(await campaignOf(id)).toMatchObject({ opened_count: 0, unique_click_count: 0 });
  });

  it('nothing without signing in', () => {
    const input: AppEventInput = { channel: 'POPUP', campaign_id: 'x', kind: 'VIEWED' };
    expect(() => campaignAppResolvers.Mutation.recordAppCampaignEvent({}, { input }, ctxOf(null))).toThrow(/authenticat/i);
  });

  it('nothing of somebody it was called off for, and everything while it is on its way', async () => {
    const id = await started(written());
    const seen = { channel: 'NOTIFICATION', campaign_id: id, kind: 'VIEWED' } as const;
    await AppRecipientModel.updateOne({ campaign_id: id }, { $set: { status: 'SKIPPED', reason_code: 'CANCELLED' } });
    expect(await report(asha, seen)).toBe(false);
    await AppRecipientModel.updateOne({ campaign_id: id }, { $set: { status: 'SENDING' } });
    expect(await report(asha, seen)).toBe(true);
    expect(await kinds(id)).toEqual([['OPENED', 'ANDROID']]);
  });
});

describe('what an older app says without reporting anything', () => {
  it('reading a notification opens it, the first time', async () => {
    const id = await started(written());
    const [row] = await inboxOf(asha);
    const read = () => as(asha, () => markNotificationRead({}, { user_notification_doc_id: String(row._id) }, ctxOf(asha, 'IOS')));
    expect(await read()).toBe(true);
    expect(await read()).toBe(true);
    expect(await campaignOf(id)).toMatchObject({ opened_count: 1, open_count: 1, delivered_count: 1 });
    expect(await kinds(id)).toEqual([['OPENED', 'IOS']]);
    expect((await inboxOf(asha))[0].read_at).not.toBeNull();
  });

  it('reading all of them opens every campaign among them, and nothing else', async () => {
    const first = await started(written());
    const second = await started(written());
    await notificationService.create({ title: 'Plain', body: 'B', scope: 'USER', target_user_ids: [String(asha._id)], silent: true });
    expect(await as(asha, () => markAllNotificationsRead({}, {}, ctxOf(asha, 'WEB')))).toBe(true);
    for (const id of [first, second]) expect(await kinds(id)).toEqual([['OPENED', 'WEB']]);
    expect((await inboxOf(asha)).every((row) => row.read_at)).toBe(true);
    // There is nothing left to read, so nothing more to say.
    await as(asha, () => markAllNotificationsRead({}, {}, ctxOf(asha, 'WEB')));
    expect(await kinds(first)).toHaveLength(1);
  });

  it('closing a popup says it was seen and closed', async () => {
    const id = await started(popup());
    const shown = await AppPopupModel.findOne().lean();
    const close = () => as(asha, () => popups({}, { id: String(shown?._id) }, ctxOf(asha, 'IOS')));
    expect(await close()).toBe(true);
    expect(await close()).toBe(true);
    expect(await kinds(id)).toEqual([['VIEWED', 'IOS'], ['DISMISSED', 'IOS']]);
    expect(await campaignOf(id)).toMatchObject({ opened_count: 1, dismissed_count: 1 });
  });

  it('closing one whose showing was reported says only that it was closed', async () => {
    const id = await started(popup());
    await report(asha, { channel: 'POPUP', campaign_id: id, kind: 'VIEWED' });
    await AppRecipientModel.updateOne({ campaign_id: id }, { $set: { last_opened_at: new Date(Date.now() - 60_000) } });
    const shown = await AppPopupModel.findOne().lean();
    await as(asha, () => popups({}, { id: String(shown?._id) }, ctxOf(asha)));
    expect(await kinds(id)).toEqual([['VIEWED', 'ANDROID'], ['DISMISSED', 'ANDROID']]);
    expect(await rowOf(id, asha)).toMatchObject({ open_count: 1 });
  });

  it('watching a status says it was seen', async () => {
    const id = await started(status());
    const slide = await OfficialStatusModel.findOne().lean();
    expect(await as(asha, async () => watch({}, { status_doc_id: String(slide?._id) }, ctxOf(asha, 'NONE')))).toBe(true);
    // A caller that does not say what it is on has no device to name.
    expect(await kinds(id)).toEqual([['VIEWED', '']]);
    expect(await campaignOf(id)).toMatchObject({ opened_count: 1, open_count: 1 });
  });

  it('never fails because it could not be noted', async () => {
    await started(popup());
    const shown = await AppPopupModel.findOne().lean();
    jest.spyOn(AppRecipientModel, 'findOne').mockImplementation(() => {
      throw new Error('rows are away');
    });
    expect(await popups({}, { id: String(shown?._id) }, ctxOf(asha))).toBe(true);
    expect(logs.server.error).toHaveBeenCalledWith('campaigns', 'appTracking', expect.objectContaining({ campaign_id: expect.any(String) }));
  });

  it('says nothing of somebody the campaign was not for', async () => {
    const id = await started(popup());
    const stranger = await member({ first_name: 'Stranger' });
    const shown = await AppPopupModel.findOne().lean();
    expect(await popups({}, { id: String(shown?._id) }, ctxOf(stranger))).toBe(true);
    expect(await events(id)).toEqual([]);
  });
});

describe('an inbox on the devices a campaign was for', () => {
  it('shows, counts and reads only what is for the device asking', async () => {
    const { _id } = await member({ first_name: 'Bilal', platforms: ['IOS', 'WEB'] });
    const bilal = { _id };
    const id = await started(written({ devices: ['IOS'], name: 'For iPhones' }));
    await notificationService.create({ title: 'Plain', body: 'B', scope: 'USER', target_user_ids: [String(bilal._id)], silent: true });
    const titles = async (on: keyof typeof APPS) => (await myNotifications({}, {}, ctxOf(bilal, on))).map((row) => row.notification?.title);
    const unread = (on: keyof typeof APPS) => myUnreadNotificationCount({}, {}, ctxOf(bilal, on));

    expect(await titles('IOS')).toEqual(['Plain', 'Pods this weekend']);
    expect(await titles('WEB')).toEqual(['Plain']);
    expect(await titles('NONE')).toEqual(['Plain']);
    expect([await unread('IOS'), await unread('WEB'), await unread('NONE')]).toEqual([2, 1, 1]);
    // The whole inbox, for a caller on the server that asks about no device.
    expect(await notificationService.listForUser(String(bilal._id))).toHaveLength(2);
    expect(await notificationService.unreadCountForUser(String(bilal._id))).toBe(2);

    await markAllNotificationsRead({}, {}, ctxOf(bilal, 'WEB'));
    expect([await unread('IOS'), await unread('WEB')]).toEqual([1, 0]);
    expect(await events(id)).toEqual([]);
    await markAllNotificationsRead({}, {}, ctxOf(bilal, 'IOS'));
    expect(await unread('IOS')).toBe(0);
    expect(await kinds(id)).toEqual([['OPENED', 'IOS']]);
  });

  it('says which campaign a notification belongs to, and nothing for one that has none', async () => {
    const id = await started(written());
    await notificationService.create({ title: 'Plain', body: 'B', scope: 'USER', target_user_ids: [String(asha._id)], silent: true });
    const rows = await myNotifications({}, { unreadOnly: true, limit: 10 }, ctxOf(asha));
    expect(rows.map((row) => row.notification?.campaign_id)).toEqual([null, id]);
  });
});

describe('what is written because of it', () => {
  it('is nobody’s edit: none of it is in the change log', async () => {
    await phone(asha);
    const id = await started(popup());
    await TableChangeLogModel.deleteMany({});
    await report(asha, { channel: 'POPUP', campaign_id: id, kind: 'VIEWED' });
    await report(asha, { channel: 'POPUP', campaign_id: id, kind: 'CLICKED', url: '/pod-ideas' });
    const late = await member({ first_name: 'Late' });
    await as(late, () => appPopupResolvers.Query.activeAppPopup({}, { platform: 'ANDROID' }, ctxOf(late)));
    await report(late, { channel: 'POPUP', campaign_id: id, kind: 'DISMISSED' });
    expect(await campaignOf(id)).toMatchObject({ sent_count: 2, opened_count: 2, unique_click_count: 1, dismissed_count: 1 });
    // An edit of theirs is in it, so the log is on.
    await as(asha, () => AppPopupModel.updateOne({ campaign_id: id }, { $set: { name: 'Renamed' } }).exec());
    // Given a moment: the log is written behind the edit.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await TableChangeLogModel.distinct('collection_name')).toEqual(['apppopups']);
  });

  it('is what the account did after following it, even when the audience was a lead', async () => {
    const id = await started(status());
    await report(asha, { channel: 'STATUS', campaign_id: id, kind: 'CLICKED' });
    await AppRecipientModel.updateOne({ campaign_id: id }, { $set: { person_type: 'VENUE_LEAD', clicked_at: new Date(Date.now() - 60_000) } });
    await PodMemberModel.collection.insertOne({ user_id: asha._id, joined_at: new Date(), status: 'JOINED' } as never);
    await PaymentModel.collection.insertOne({ user_id: asha._id, status: 'SUCCESS', paid_at: new Date(), total: 499, target_type: 'POD' } as never);
    await runConversionTick();
    expect(await campaignOf(id)).toMatchObject({ conversions: 1, revenue: 499 });
    expect(await rowOf(id, asha)).toMatchObject({ conversions: 1, revenue: 499 });
  });
});
