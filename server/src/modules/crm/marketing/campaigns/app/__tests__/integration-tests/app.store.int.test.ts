jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import mongoose, { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { makeContext } from '@test/harness';
import { AppPopupModel } from '@modules/engagement/appPopup/appPopup.model';
import { appPopupService } from '@modules/engagement/appPopup/appPopup.service';
import { NotificationModel } from '@modules/engagement/notification/notification.model';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { OfficialStatusModel } from '@modules/engagement/officialStatus/officialStatus.model';
import { officialStatusService } from '@modules/engagement/officialStatus/officialStatus.service';
import { leadMoveResolvers } from '@modules/crm/leadMove/leadMove.resolver';
import { audienceListService } from '../../../../audienceList.service';
import { contact, define, venue } from '../../../../crmAudience/__tests__/fixtures';
import { campaignResolvers } from '../../../campaign.resolver';
import { accountKeys, leadKeys, personCampaigns, personCampaignSummary } from '../../../campaignHistory';
import { RECIPIENT_FILTERS, type CampaignRow, type RecipientFilter } from '../../../campaignStore';
import { storeOf } from '../../../campaignStores';
import { runAppTick } from '../../../campaignTick';
import { member } from '../../../__tests__/helpers';
import { AppRecipientModel } from '../../appCampaignRecipient.model';
import { appRecipients, appStore } from '../../app.store';
import { recordAppEvent } from '../../app.tracking';
import { saveAppCampaign } from '../../app.service';
import { campaignOf, expo, inboxOf, launch, OWNER, phone, popup, status, written } from '../helpers';

/** App campaigns as the campaign screens read them: lists, one in full, its people, and one person’s own. */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
let pushes: ReturnType<typeof expo>;
beforeEach(() => {
  pushes = expo();
});
afterEach(() => pushes.restore());

const marketer = (): GraphQLContext => makeContext({ id: OWNER, roles: ['MARKETING_MANAGER'] });
const { campaignsTable, campaignDetail, campaignRecipientsTable, campaignRecipient, campaignRecipientsCsv } = campaignResolvers.Query;

async function started(input: Parameters<typeof launch>[0]): Promise<string> {
  const id = await launch(input);
  await runAppTick();
  return id;
}

/** A notification to three people, one of them on a phone it can push to, and one it leaves out. */
async function told() {
  const [asha, bilal] = await Promise.all(['Asha', 'Bilal', 'Chitra'].map((first_name) => member({ first_name, platforms: ['WEB'] })));
  await member({ first_name: 'Dev', platforms: ['IOS'] });
  await phone(asha);
  const id = await started(written({ devices: ['ANDROID', 'WEB'], description: 'For the weekend' }));
  return { id, asha, bilal };
}

describe('listing them', () => {
  it('lists each kind with its own, and all three together', async () => {
    const { id } = await told();
    const p = await started(popup());
    const s = await launch(status(), new Date(Date.now() + 86_400_000));
    const ids = async (channels: ('NOTIFICATION' | 'POPUP' | 'STATUS' | 'EMAIL')[]) => (await campaignsTable({}, { channels, query: { sort_by: 'created_at', sort_dir: 'asc' } }, marketer())).rows.map((row) => row.id);
    expect(await ids(['NOTIFICATION'])).toEqual([id]);
    expect(await ids(['POPUP'])).toEqual([p]);
    expect(await ids(['STATUS'])).toEqual([s]);
    expect(await ids(['EMAIL', 'NOTIFICATION', 'POPUP', 'STATUS'])).toEqual([id, p, s]);
  });

  it('says how each stands', async () => {
    const { id, asha } = await told();
    await recordAppEvent({ channel: 'NOTIFICATION', campaign_id: id, kind: 'CLICKED' }, { user_id: String(asha._id), device: 'ANDROID' });
    const { rows } = await campaignsTable({}, { channels: ['NOTIFICATION'] }, marketer());
    expect(rows[0]).toMatchObject({
      channel: 'NOTIFICATION',
      name: 'Weekend pods',
      description: 'For the weekend',
      state: 'SENT',
      audience: { kind: 'ALL_USERS', list_id: null, name: '', list_kind: null, list_mode: null },
      ends_at: null,
      error: null,
      actions: ['DUPLICATE'],
      stats: { total: 4, reachable: 3, pending: 0, sent: 3, delivered: 1, opened: 1, clicked: 1, replied: 0, dismissed: 0, unsubscribed: 0, skipped: 1, failed: 0, opens: 0, clicks: 1, machine_opens: 0, cost: 0 },
    });
    expect(rows[0].started_at).not.toBeNull();
    expect(rows[0].sent_at).not.toBeNull();
  });

  it('says nothing yet of one that is only written, and which list one is for', async () => {
    const list = await audienceListService.create({ name: 'Everybody', owner: 'Asha', filters: [] });
    await saveAppCampaign(status({ audience: { kind: 'LIST', list_id: list.id } }), OWNER);
    const { rows } = await campaignsTable({}, { channels: ['STATUS'], list_id: list.id }, marketer());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ state: 'DRAFT', audience: { kind: 'LIST', list_id: list.id }, stats: { total: 0, reachable: 0, sent: 0 } });
    expect(await appStore.listIds(rows[0].id)).toEqual([list.id]);
  });

  it('offers what can be done with one as it stands', () => {
    const row = (channel: string, state: string, over = {}) => ({ channel, state, sent: 0, failed: 0, ...over }) as unknown as CampaignRow;
    expect(appStore.actions(row('NOTIFICATION', 'SENDING'))).toEqual(['PAUSE', 'CANCEL', 'DUPLICATE']);
    expect(appStore.actions(row('POPUP', 'SENDING'))).toEqual(['CANCEL', 'DUPLICATE']);
    expect(appStore.actions(row('STATUS', 'LIVE', { sent: 9 }))).toEqual(['END', 'DUPLICATE']);
    expect(appStore.actions(row('STATUS', 'ENDED', { sent: 9 }))).toEqual(['DUPLICATE']);
    expect(appStore.actions(row('POPUP', 'DRAFT'))).toEqual(['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE']);
  });
});

describe('one in full', () => {
  it('shows its audience, its link, what it says and the push figures', async () => {
    const { id, asha, bilal } = await told();
    await recordAppEvent({ channel: 'NOTIFICATION', campaign_id: id, kind: 'CLICKED' }, { user_id: String(asha._id), device: 'ANDROID' });
    await recordAppEvent({ channel: 'NOTIFICATION', campaign_id: id, kind: 'CLICKED' }, { user_id: String(asha._id), device: 'WEB' });
    await recordAppEvent({ channel: 'NOTIFICATION', campaign_id: id, kind: 'CLICKED' }, { user_id: String(bilal._id), device: 'WEB' });
    const detail = await campaignDetail({}, { channel: 'NOTIFICATION', id }, marketer());
    expect(detail.skips).toEqual([{ reason: 'NO_DEVICE', count: 1 }]);
    expect(detail.links).toEqual([{ index: 0, url: '/pod-ideas', kind: 'LINK', clicks: 3, people: 2, last_at: expect.any(String) }]);
    expect(detail.where.platforms).toEqual([{ label: 'ANDROID', count: 2 }, { label: 'WEB', count: 2 }]);
    expect((detail as { app?: unknown }).app).toMatchObject({
      channel: 'NOTIFICATION',
      devices: ['WEB', 'ANDROID'],
      notification: { title: 'Pods this weekend', body: 'See what is on near you', link_url: '/pod-ideas', image_url: '', silent: false },
      popup: null,
      status: null,
      ends_at: null,
      open_ended: false,
      ignore_quiet: false,
      audience: { kind: 'ALL_USERS', list_id: null, exclude_list_ids: [] },
      notification_id: String((await NotificationModel.findOne().lean())?._id),
      popup_id: null,
      status_id: null,
      push_delivered: 1,
      push_failed: 0,
    });
  });

  it('shows one that is only written, with nobody yet and a link nobody has followed', async () => {
    const id = await saveAppCampaign(popup(), OWNER);
    const detail = await campaignDetail({}, { channel: 'POPUP', id }, marketer());
    expect(detail).toMatchObject({ audience: null, skips: [], links: [] });
    expect((detail as { app?: unknown }).app).toMatchObject({ popup: { cta_url: '/pod-ideas' }, popup_id: null });

    await member({ first_name: 'Asha' });
    const live = await started(popup({ ends_at: new Date(Date.now() + 86_400_000).toISOString() }));
    const shown = await campaignDetail({}, { channel: 'POPUP', id: live }, marketer());
    expect(shown.links).toEqual([{ index: 0, url: '/pod-ideas', kind: 'CTA', clicks: 0, people: 0, last_at: null }]);
    expect((shown as { app?: { ends_at: string } }).app?.ends_at).toEqual(expect.any(String));
  });

  it('is not one of another kind', async () => {
    const id = await saveAppCampaign(popup(), OWNER);
    await expect(campaignDetail({}, { channel: 'STATUS', id }, marketer())).rejects.toThrow('Campaign not found');
  });
});

describe('who it was for', () => {
  it('finds the people who did each thing', async () => {
    const { id, asha, bilal } = await told();
    const viewer = (person: { _id: Types.ObjectId }) => ({ user_id: String(person._id), device: 'ANDROID' as const });
    await recordAppEvent({ channel: 'NOTIFICATION', campaign_id: id, kind: 'CLICKED' }, viewer(asha));
    await recordAppEvent({ channel: 'NOTIFICATION', campaign_id: id, kind: 'VIEWED' }, viewer(bilal));
    await AppRecipientModel.updateOne({ campaign_id: id, slot: String(bilal._id) }, { $set: { dismissed_at: new Date(), conversions: 1 } });
    await AppRecipientModel.create({ campaign_id: id, channel: 'NOTIFICATION', slot: 'waiting', person_type: 'USER', name: 'Waiting', status: 'PENDING' });
    await AppRecipientModel.create({ campaign_id: id, channel: 'NOTIFICATION', slot: 'failed', person_type: 'USER', name: 'Failed', status: 'FAILED', reason: 'no room' });

    const who = async (which: RecipientFilter) =>
      (await campaignRecipientsTable({}, { channel: 'NOTIFICATION', id, which, query: { sort_by: 'name', sort_dir: 'asc' } }, marketer())).rows.map((row) => row.name);
    const found = Object.fromEntries(await Promise.all(RECIPIENT_FILTERS.map(async (which) => [which, await who(which)])));
    expect(found).toEqual({
      ALL: ['Asha', 'Bilal', 'Chitra', 'Dev', 'Failed', 'Waiting'],
      PENDING: ['Waiting'],
      SENT: ['Asha', 'Bilal', 'Chitra'],
      DELIVERED: ['Asha', 'Bilal'],
      OPENED: ['Asha', 'Bilal'],
      NOT_OPENED: ['Chitra'],
      CLICKED: ['Asha'],
      NOT_CLICKED: ['Bilal', 'Chitra'],
      REPLIED: [],
      UNSUBSCRIBED: [],
      DISMISSED: ['Bilal'],
      CONVERTED: ['Bilal'],
      SKIPPED: ['Dev'],
      FAILED: ['Failed'],
    });
  });

  it('shows one person with everything they did, and the devices that took the push', async () => {
    const { id, asha } = await told();
    await recordAppEvent({ channel: 'NOTIFICATION', campaign_id: id, kind: 'CLICKED' }, { user_id: String(asha._id), device: 'ANDROID' });
    const { rows } = await campaignRecipientsTable({}, { channel: 'NOTIFICATION', id, query: { filters: [{ field: 'push_devices', op: 'eq', value: 'ANDROID' }] } }, marketer());
    expect(rows).toEqual([expect.objectContaining({ name: 'Asha', person_type: 'USER', person_id: String(asha._id), address: '', status: 'SENT', reason_code: null, push_devices: ['ANDROID'], click_count: 1, cost: 0 })]);
    const one = await campaignRecipient({}, { channel: 'NOTIFICATION', id, recipient_id: rows[0].id }, marketer());
    expect(one.recipient.name).toBe('Asha');
    expect(one.events.map((event) => [event.kind, event.platform])).toEqual([['DELIVERED', 'ANDROID'], ['CLICKED', 'ANDROID']]);
    await expect(campaignRecipient({}, { channel: 'NOTIFICATION', id, recipient_id: 'x' }, marketer())).rejects.toThrow('That person is not in this campaign');
    await expect(campaignRecipient({}, { channel: 'NOTIFICATION', id, recipient_id: String(new Types.ObjectId()) }, marketer())).rejects.toThrow('That person is not in this campaign');
  });

  it('gives everybody as a file', async () => {
    const { id } = await told();
    const csv = await campaignRecipientsCsv({}, { channel: 'NOTIFICATION', id }, marketer());
    expect(csv.split('\n')).toHaveLength(5);
    expect(csv).toContain('"Dev","USER","","SKIPPED","NO_DEVICE"');
  });

  it('keeps the people of a list of leads to the seats that work with leads, even once the list is gone', async () => {
    await member({ first_name: 'Asha', email: 'asha@x.com' });
    await venue('Clay Studio', { contacts: [contact({ email: 'asha@x.com' })] });
    const list = await audienceListService.createCrm({ name: 'Venue leads', owner: 'Asha', definition: define(['VENUE_LEAD']) });
    const id = await started(status({ audience: { kind: 'LIST', list_id: list.id } }));
    await audienceListService.remove(list.id);
    expect(await appRecipients.hasLeads(id)).toBe(true);
    const ask = (ctx: GraphQLContext) => campaignRecipientsTable({}, { channel: 'STATUS', id }, ctx);
    await expect(ask(makeContext({ roles: ['CITY_ADMIN'] }))).rejects.toThrow('Access Denied');
    expect((await ask(marketer())).rows).toEqual([expect.objectContaining({ name: 'Asha', person_type: 'VENUE_LEAD', address: '' })]);

    const everybody = await started(status());
    expect(await appRecipients.hasLeads(everybody)).toBe(false);
  });
});

describe('one person’s own', () => {
  it('is every campaign they were part of, under its own kind', async () => {
    const asha = await member({ first_name: 'Asha' });
    const n = await started(written());
    const p = await started(popup());
    const s = await started(status());
    const { rows, total } = await personCampaigns(await accountKeys(String(asha._id)), null, null, false);
    expect(total).toBe(3);
    expect(rows.map((row) => [row.channel, row.campaign_id, row.campaign?.state]).sort()).toEqual([['NOTIFICATION', n, 'SENT'], ['POPUP', p, 'LIVE'], ['STATUS', s, 'LIVE']].sort());
    expect(await personCampaignSummary(await accountKeys(String(asha._id)))).toMatchObject({ campaigns: 3, sent: 3, by_channel: [{ channel: 'NOTIFICATION', count: 1 }, { channel: 'POPUP', count: 1 }, { channel: 'STATUS', count: 1 }] });
  });

  it('is a lead’s too: by the account behind it, or as a lead with none — and it goes with a lead that is moved', async () => {
    await member({ first_name: 'Asha', email: 'asha@x.com' });
    const known = await venue('Clay Studio', { contacts: [contact({ email: 'asha@x.com' })] });
    const unknown = await venue('No account', { contacts: [contact({ email: 'nobody@x.com' })] });
    const list = await audienceListService.createCrm({ name: 'Venue leads', owner: 'Asha', definition: define(['VENUE_LEAD']) });
    const id = await started(popup({ audience: { kind: 'LIST', list_id: list.id } }));
    const of = async (type: 'VENUE_LEAD' | 'HOST_LEAD', leadId: unknown) => (await personCampaigns(await leadKeys(type, String(leadId)), null, null, true)).rows;
    expect(await of('VENUE_LEAD', known._id)).toEqual([expect.objectContaining({ channel: 'POPUP', campaign_id: id, recipient: expect.objectContaining({ status: 'SENT' }) })]);
    expect(await of('VENUE_LEAD', unknown._id)).toEqual([expect.objectContaining({ campaign_id: id, recipient: expect.objectContaining({ status: 'SKIPPED', reason_code: 'NO_ACCOUNT' }) })]);

    await leadMoveResolvers.Mutation.moveCrmLeads(null, { input: { from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: [String(unknown._id)] } }, makeContext({ roles: ['CRM_MANAGER'] }));
    expect(await of('HOST_LEAD', unknown._id)).toEqual([expect.objectContaining({ campaign_id: id, recipient: expect.objectContaining({ person_type: 'HOST_LEAD' }) })]);
  });

  it('includes what they were shown before there were campaigns, as far as it was kept', async () => {
    const asha = await member({ first_name: 'Asha' });
    const viewer = String(asha._id);
    const window = { start_at: new Date(Date.now() - 1_000).toISOString(), end_at: new Date(Date.now() + 86_400_000).toISOString() };
    const read = await notificationService.create({ title: 'Read once', body: 'B', scope: 'USER', target_user_ids: [viewer], silent: true }, OWNER);
    await notificationService.create({ title: 'Never read', body: 'B', scope: 'USER', target_user_ids: [viewer], silent: true }, OWNER);
    // The platform’s own, which nobody sent.
    await notificationService.create({ title: 'New follower', body: 'B', scope: 'USER', target_user_ids: [viewer], silent: true });
    const [first] = (await inboxOf(asha)).filter((row) => String(row.notification_id) === read.id);
    await notificationService.markRead(viewer, String(first._id));
    const closed = await appPopupService.create({ name: 'Old popup', image_url: 'https://x.test/a.jpg', ...window });
    await appPopupService.markSeen(viewer, closed.id);
    const watched = await officialStatusService.create({ title: 'Old status', media_url: 'https://x.test/a.jpg', media_type: 'IMAGE', caption: '', link_url: '', scope: 'GLOBAL', location_ids: [], expiry: 'NEVER', custom_expires_at: null, is_active: true });
    await officialStatusService.markSeen(viewer, watched.id);

    const keys = await accountKeys(viewer);
    const { rows } = await personCampaigns(keys, null, null, false);
    const seen = (title: string) => rows.find((row) => row.title === title);
    expect(rows.map((row) => row.title).sort()).toEqual(['Never read', 'Old popup', 'Old status', 'Read once']);
    expect(rows.every((row) => row.campaign === null)).toBe(true);
    expect(seen('Read once')).toMatchObject({ channel: 'NOTIFICATION', recipient: { status: 'SENT', open_count: 1, person_type: 'USER', person_id: viewer } });
    expect(seen('Read once')?.recipient.opened_at).not.toBeNull();
    expect(seen('Never read')?.recipient).toMatchObject({ opened_at: null, open_count: 0, delivered_at: null });
    expect(seen('Old popup')?.recipient.dismissed_at).not.toBeNull();
    expect(seen('Old status')?.recipient).toMatchObject({ dismissed_at: null, open_count: 1 });

    // The same rows every time they are asked for, with nothing to open in them.
    const again = await personCampaigns(keys, null, null, false);
    expect(again.rows.map((row) => row.id)).toEqual(rows.map((row) => row.id));
    expect(await campaignResolvers.PersonCampaign.events({ id: rows[0].id })).toEqual([]);

    // Its record is gone, or a campaign made it: then it is not one of these.
    await NotificationModel.deleteMany({ title: 'Never read' });
    await AppPopupModel.updateOne({ _id: closed.id }, { $set: { campaign_id: 'some-campaign' } });
    await OfficialStatusModel.deleteMany({});
    expect((await personCampaigns(keys, null, null, false)).rows.map((row) => row.title)).toEqual(['Read once']);
  });

  it('is nothing for a person who is neither an account nor a lead that was ever written to', async () => {
    expect(await appRecipients.ofPerson({ type: 'SUBSCRIBER', id: '', emails: ['a@x.com'], numbers: [], user_id: null })).toEqual([]);
    expect(await appRecipients.ofPerson({ type: 'VENUE_LEAD', id: String(new Types.ObjectId()), emails: [], numbers: [], user_id: null })).toEqual([]);
  });
});

describe('its place among the stores', () => {
  it('is the store of each app channel', async () => {
    for (const channel of ['NOTIFICATION', 'POPUP', 'STATUS'] as const) expect(storeOf(channel)).toBe(appStore);
    expect(await appRecipients.byId('x')).toBeNull();
    const id = await saveAppCampaign(popup(), OWNER);
    expect((await campaignOf(id)).channel).toBe('POPUP');
  });
});
