jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import mongoose, { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { makeContext } from '@test/harness';
import { ExpoPushTokenModel, NotificationModel, UserNotificationModel } from '@modules/engagement/notification/notification.model';
import { audienceListService } from '../../../../audienceList.service';
import { contact, define, venue } from '../../../../crmAudience/__tests__/fixtures';
import { campaignResolvers } from '../../../campaign.resolver';
import { CampaignSettingsModel } from '../../../campaignSettings.model';
import { forgetCampaignSettings, updateCampaignSettings } from '../../../campaignSettings.service';
import { runAppTick } from '../../../campaignTick';
import { member, memberList } from '../../../__tests__/helpers';
import { AppCampaignModel } from '../../appCampaign.model';
import { AppRecipientModel } from '../../appCampaignRecipient.model';
import { campaignAppResolvers } from '../../app.resolver';
import { appCampaignById, launchAppCampaign, removeAppCampaign, saveAppCampaign, sendAppTest, type AppCampaignInput } from '../../app.service';
import { campaignOf, expo, launch, OWNER, phone, popup, rowsOf, status, written } from '../helpers';

/** Writing, launching and trying out an app campaign, and what the campaign screens do with one. */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
let pushes: ReturnType<typeof expo>;
beforeEach(() => {
  pushes = expo();
});
afterEach(async () => {
  pushes.restore();
  forgetCampaignSettings();
  await CampaignSettingsModel.deleteMany({});
});

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);
const marketer = () => makeContext({ id: OWNER, roles: ['MARKETING_MANAGER'] });
const cityAdmin = () => makeContext({ roles: ['CITY_ADMIN'] });

type When = { when: 'DRAFT' | 'NOW' | 'LATER'; at?: string };
const AS_DRAFT: When = { when: 'DRAFT' };
const save = (input: AppCampaignInput, schedule = AS_DRAFT, ctx: GraphQLContext = marketer()) =>
  campaignAppResolvers.Mutation.saveAppCampaign({}, { input: { ...input, schedule } }, ctx);

describe('saving one', () => {
  it('keeps it as a draft, for the settings’ devices, until it is launched', async () => {
    await updateCampaignSettings({ app_devices: ['IOS', 'WEB'] });
    const saved = await save(written({ description: '  For the weekend ' }));
    expect(saved).toMatchObject({ channel: 'NOTIFICATION', name: 'Weekend pods', description: 'For the weekend', state: 'DRAFT', audience: { kind: 'ALL_USERS', list_id: null }, actions: ['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE'] });
    expect(await campaignOf(saved.id)).toMatchObject({ devices: ['WEB', 'IOS'], created_by: OWNER, engine: null, content: { notification: { title: 'Pods this weekend' }, popup: null, status: null } });
  });

  it('may be half-written, and changed until it starts', async () => {
    const { id } = await save({ channel: 'POPUP', name: 'Half', audience: { kind: 'ALL_USERS' }, devices: ['ANDROID'] });
    await member({ first_name: 'Asha', platforms: ['ANDROID'] });
    const changed = await save(popup({ id, name: 'Whole', devices: ['ANDROID', 'IOS'], ends_at: inDays(2).toISOString() }), { when: 'LATER', at: inDays(1).toISOString() });
    expect(changed).toMatchObject({ id, name: 'Whole', state: 'SCHEDULED', actions: ['EDIT', 'LAUNCH', 'CANCEL', 'DUPLICATE'] });

    // Changing a scheduled one takes it back to being written.
    const again = await save(popup({ id, name: 'Whole again', devices: ['ANDROID'] }));
    expect(again).toMatchObject({ state: 'DRAFT', scheduled_at: null });
    const started = await save(popup({ id, devices: ['ANDROID'] }), { when: 'NOW' });
    expect(started).toMatchObject({ state: 'SENDING', actions: ['CANCEL', 'DUPLICATE'] });
    await expect(save(popup({ id }))).rejects.toThrow('That campaign has started and cannot be changed');
  });

  it.each([
    [{ name: 'ab' }, 'name'],
    [{ description: 'a'.repeat(601) }, 'description'],
    [{ audience: { kind: 'SUBSCRIBERS' as const } }, 'audience'],
    [{ audience: { kind: 'LIST' as const, list_id: 'x' } }, 'audience'],
    [{ audience: { kind: 'ALL_USERS' as const, exclude_list_ids: ['x'] } }, 'exclude_list_ids'],
    [{ devices: ['FRIDGE' as never] }, 'devices'],
    [{ notification: { title: 'a'.repeat(121) } }, 'notification.title'],
  ])('refuses %j, and says where', async (over, field) => {
    await expect(saveAppCampaign(written(over), OWNER)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT', field } });
    expect(await AppCampaignModel.countDocuments()).toBe(0);
  });

  it('refuses an end that is no time, or has passed; a notification has none', async () => {
    await expect(saveAppCampaign(popup({ ends_at: 'soon' }), OWNER)).rejects.toMatchObject({ message: 'Pick when it stops being shown', extensions: { field: 'ends_at' } });
    await expect(saveAppCampaign(popup({ ends_at: inDays(-1).toISOString() }), OWNER)).rejects.toMatchObject({ extensions: { field: 'ends_at' } });
    const id = await saveAppCampaign(written({ ends_at: inDays(-1).toISOString() }), OWNER);
    expect((await campaignOf(id)).ends_at).toBeNull();
  });

  it('never changes one of another kind, or one there is not', async () => {
    const { id } = await save(written());
    await expect(save(popup({ id }))).rejects.toMatchObject({ message: 'Campaign not found', extensions: { code: 'NOT_FOUND' } });
    await expect(save(written({ id: 'nothing' }))).rejects.toThrow('Campaign not found');
    await expect(appCampaignById(id, 'STATUS')).rejects.toThrow('Campaign not found');
    expect((await appCampaignById(id, 'NOTIFICATION')).campaign_id).toBe(id);
  });
});

describe('launching one', () => {
  it('keeps who it was for, its tags and when it started', async () => {
    await member({ first_name: 'Asha', city: 'Pune' });
    const list = await memberList('Pune', 'Pune people');
    const out = await memberList('Delhi', 'Delhi people');
    const id = await launch(written({ audience: { kind: 'LIST', list_id: list.id, exclude_list_ids: [out.id] } }));
    expect(await campaignOf(id)).toMatchObject({
      status: 'SENDING',
      engine: 2,
      audience: 'AUDIENCE_LIST',
      audience_snapshot: { list_id: list.id, name: 'Pune people', kind: 'IN_APP', mode: 'LIVE', excluded: [{ list_id: out.id, name: 'Delhi people' }] },
      utm: { source: 'push', medium: 'campaign', campaign: expect.stringContaining('weekend-pods-') },
    });
    await updateCampaignSettings({ utm_enabled: false });
    expect((await campaignOf(await launch(status()))).utm).toBeNull();
  });

  it('is refused while something is missing, or when it would end before it starts', async () => {
    await member({ first_name: 'Asha' });
    const half = await saveAppCampaign(written({ notification: { title: 'T' } }), OWNER);
    await expect(launchAppCampaign(half, null)).rejects.toMatchObject({ message: 'Body required', extensions: { field: 'notification.body' } });
    const short = await saveAppCampaign(popup({ ends_at: inDays(1).toISOString() }), OWNER);
    await expect(launchAppCampaign(short, inDays(2))).rejects.toMatchObject({ message: 'It has to end after it starts', extensions: { field: 'ends_at' } });
    expect((await campaignOf(short)).status).toBe('DRAFT');
  });

  it('is refused when it would reach nobody, and says why', async () => {
    const launchOf = async (over: Partial<AppCampaignInput>) => launchAppCampaign(await saveAppCampaign(written(over), OWNER), null);
    const empty = await memberList('Nowhere', 'Empty');
    const refused = (message: string) => ({ message, extensions: { code: 'BAD_USER_INPUT', field: 'audience' } });
    await expect(launchOf({ audience: { kind: 'LIST', list_id: empty.id } })).rejects.toMatchObject(refused('There is nobody in this audience'));

    await venue('No account', { contacts: [contact({ email: 'nobody@x.com' })] });
    const leads = await audienceListService.createCrm({ name: 'Venue leads', owner: 'Asha', definition: define(['VENUE_LEAD']) });
    await expect(launchOf({ audience: { kind: 'LIST', list_id: leads.id } })).rejects.toMatchObject(refused('Nobody in this audience has a Duncit account, and an app campaign only reaches accounts'));

    await member({ first_name: 'Asha', platforms: ['IOS'] });
    await expect(launchOf({ devices: ['WEB'] })).rejects.toMatchObject(refused('Nobody in this audience can be reached in the app. Check the devices, and the lists that are left out.'));
    expect(await AppCampaignModel.countDocuments({ status: { $ne: 'DRAFT' } })).toBe(0);
  });

  it('is refused the second time', async () => {
    await member({ first_name: 'Asha' });
    const id = await launch(written());
    await expect(launchAppCampaign(id, null)).rejects.toThrow('That campaign has already started');
    await expect(launchAppCampaign('nothing', null)).rejects.toThrow('Campaign not found');
  });
});

describe('what the campaign screens do', () => {
  const ref = (channel: 'NOTIFICATION' | 'POPUP' | 'STATUS', id: string) => ({ channel, id });
  const { launchCampaign, pauseCampaign, resumeCampaign, cancelCampaign, endCampaign, retryCampaign, deleteCampaign } = campaignResolvers.Mutation;

  it('launches a saved one, pauses, resumes and calls it off', async () => {
    await member({ first_name: 'Asha' });
    const { id } = await save(written());
    const at = ref('NOTIFICATION', id);
    expect(await launchCampaign({}, { ...at, schedule: { when: 'NOW' } }, marketer())).toMatchObject({ state: 'SENDING', actions: ['PAUSE', 'CANCEL', 'DUPLICATE'] });
    expect(await pauseCampaign({}, at, marketer())).toMatchObject({ state: 'PAUSED', actions: ['RESUME', 'CANCEL', 'DUPLICATE'] });
    expect(await resumeCampaign({}, at, marketer())).toMatchObject({ state: 'SENDING' });
    expect(await cancelCampaign({}, at, marketer())).toMatchObject({ state: 'CANCELLED', actions: ['DUPLICATE', 'DELETE'] });
    await runAppTick();
    expect(await UserNotificationModel.countDocuments()).toBe(0);
    expect(await deleteCampaign({}, at, marketer())).toBe(true);
    expect(await AppCampaignModel.countDocuments()).toBe(0);
  });

  it('ends a popup that is shown, and refuses what its state does not allow', async () => {
    await member({ first_name: 'Asha' });
    const { id } = await save(popup(), { when: 'NOW' });
    const at = ref('POPUP', id);
    await runAppTick();
    await expect(pauseCampaign({}, at, marketer())).rejects.toThrow('That cannot be done with this campaign as it stands');
    expect(await endCampaign({}, at, marketer())).toMatchObject({ state: 'ENDED', actions: ['DUPLICATE'], sent_at: expect.any(String) });
    await expect(endCampaign({}, at, marketer())).rejects.toThrow('That cannot be done');
    await expect(deleteCampaign({}, at, marketer())).rejects.toThrow('A campaign that reached somebody is kept');
  });

  it('tries the failed ones of a notification again', async () => {
    const asha = await member({ first_name: 'Asha' });
    await phone(asha);
    const { id } = await save(written(), { when: 'NOW' });
    const bulk = jest.spyOn(UserNotificationModel, 'bulkWrite').mockRejectedValue(new Error('no room') as never);
    await runAppTick();
    bulk.mockRestore();
    const failed = await campaignResolvers.Query.campaignDetail({}, ref('NOTIFICATION', id), marketer());
    expect(failed.campaign).toMatchObject({ state: 'FAILED', error: 'No message could be delivered: no room', actions: ['RETRY', 'DUPLICATE', 'DELETE'] });
    expect(await retryCampaign({}, ref('NOTIFICATION', id), marketer())).toMatchObject({ state: 'SENDING' });
    await runAppTick();
    expect(pushes.pushed).toHaveLength(1);
    expect(await campaignOf(id)).toMatchObject({ status: 'SENT', sent_count: 1, failed_count: 0 });
  });

  it('deletes one that reached nobody with the notification written for it', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await launch(written());
    await NotificationModel.create({ title: 'T', body: 'B', scope: 'GLOBAL', campaign_id: id });
    await AppCampaignModel.updateOne({ campaign_id: id }, { $set: { status: 'FAILED' } });
    await AppRecipientModel.create({ campaign_id: id, channel: 'NOTIFICATION', slot: 'x', person_type: 'USER', person_id: asha._id, status: 'PENDING' });
    await removeAppCampaign(id);
    expect(await NotificationModel.countDocuments()).toBe(0);
    expect(await rowsOf(id)).toEqual([]);
  });

  it('are the Marketing console’s, and a list of leads is for the seats that work with leads', async () => {
    const leads = await audienceListService.createCrm({ name: 'Venue leads', owner: 'Asha', definition: define(['VENUE_LEAD']) });
    const toLeads = written({ audience: { kind: 'LIST', list_id: leads.id } });
    await expect(save(written(), { when: 'DRAFT' }, makeContext({ roles: ['COMMUNICATIONS_MANAGER'] }))).rejects.toThrow('Access Denied');
    await expect(save(written(), { when: 'DRAFT' }, makeContext(null))).rejects.toThrow('Not authenticated');
    await expect(save(toLeads, { when: 'DRAFT' }, cityAdmin())).rejects.toThrow('Access Denied');
    await expect(save(written({ audience: { kind: 'ALL_USERS', exclude_list_ids: [leads.id] } }), { when: 'DRAFT' }, cityAdmin())).rejects.toThrow('Access Denied');
    expect(await save(written(), { when: 'DRAFT' }, cityAdmin())).toMatchObject({ state: 'DRAFT' });

    // Saved by a seat that may, it is not for one that may not.
    const saved = await save(toLeads);
    await expect(save(written({ id: saved.id }), { when: 'DRAFT' }, cityAdmin())).rejects.toThrow('Access Denied');
    await expect(deleteCampaign({}, ref('NOTIFICATION', saved.id), cityAdmin())).rejects.toThrow('Access Denied');
  });

  it('refuse a time that has passed before anything is saved', async () => {
    await expect(save(written(), { when: 'LATER', at: inDays(-1).toISOString() })).rejects.toMatchObject({ extensions: { field: 'schedule' } });
    expect(await AppCampaignModel.countDocuments()).toBe(0);
  });
});

describe('trying a notification out', () => {
  const trial = (input: AppCampaignInput['notification'], ctx = marketer()) => campaignAppResolvers.Mutation.sendAppCampaignTest({}, { input }, ctx);

  it('sends it to whoever asked and to nobody else, and it is not the campaign', async () => {
    const me = { _id: new Types.ObjectId(OWNER) };
    const other = await member({ first_name: 'Other' });
    await phone(me);
    await phone(other);
    expect(await trial({ title: ' Pods ', body: 'See it', link_url: '/earn' })).toBe(true);
    expect(pushes.pushed).toEqual([expect.objectContaining({ title: '[Test] Pods', body: 'See it', data: expect.objectContaining({ link: '/earn' }) })]);
    expect(pushes.pushed[0].data.campaign_id).toBeUndefined();
    expect(await UserNotificationModel.find().lean()).toEqual([expect.objectContaining({ user_id: me._id })]);
    const [notice] = await NotificationModel.find().lean();
    expect(notice).toMatchObject({ scope: 'USER', sent_by: null });
    expect(notice.campaign_id).toBeUndefined();
    expect(await AppCampaignModel.countDocuments()).toBe(0);
  });

  it('is refused when it could not be sent as it is, or by a seat that may not send one', async () => {
    await expect(trial({ title: 'Pods' })).rejects.toMatchObject({ extensions: { field: 'notification.body' } });
    await expect(sendAppTest(null, OWNER)).rejects.toMatchObject({ extensions: { field: 'notification.title' } });
    expect(() => trial({ title: 'Pods', body: 'See' }, makeContext({ roles: ['USER'] }))).toThrow('Access Denied');
    expect(await ExpoPushTokenModel.countDocuments()).toBe(0);
    expect(await NotificationModel.countDocuments()).toBe(0);
  });
});
