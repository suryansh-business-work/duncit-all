jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } } }));

import mongoose, { Types } from 'mongoose';
import { logs } from '@observability/log';
import { AppPopupModel } from '@modules/engagement/appPopup/appPopup.model';
import { appPopupService } from '@modules/engagement/appPopup/appPopup.service';
import { OfficialStatusModel } from '@modules/engagement/officialStatus/officialStatus.model';
import { officialStatusService } from '@modules/engagement/officialStatus/officialStatus.service';
import { UserModel } from '@modules/access/user/user.model';
import { audienceListService } from '../../../../audienceList.service';
import { contact, define, venue } from '../../../../crmAudience/__tests__/fixtures';
import { cancelMessages } from '../../../campaignMessages';
import { CampaignSettingsModel } from '../../../campaignSettings.model';
import { forgetCampaignSettings, updateCampaignSettings } from '../../../campaignSettings.service';
import { runAppTick } from '../../../campaignTick';
import type { CampaignDevice } from '../../../campaign.types';
import { events, member, memberList } from '../../../__tests__/helpers';
import { AppCampaignModel } from '../../appCampaign.model';
import { AppRecipientModel } from '../../appCampaignRecipient.model';
import { appEngine } from '../../app.engine';
import { forgetExclusions } from '../../app.gate';
import { endAppCampaign } from '../../app.service';
import { campaignOf, launch, OWNER, popup, rowOf, rowsOf, status } from '../helpers';

/**
 * A popup or a status while it is shown: who sees it and on what, who starts to
 * while it is live, and when it stops — read through the calls the apps make.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => forgetExclusions());
afterEach(async () => {
  jest.restoreAllMocks();
  forgetCampaignSettings();
  await CampaignSettingsModel.deleteMany({});
});

type Person = { _id: Types.ObjectId };
const DAY = 86_400_000;

/** The popup a member's app is given when it opens. */
const opens = async (user: Person, device: CampaignDevice | null = 'ANDROID') => (await appPopupService.activeFor(String(user._id), device ?? 'WEB', device))?.name ?? null;
/** The statuses a member's home screen is given. */
const rail = async (user: Person | null, device: CampaignDevice | null = 'ANDROID') => (await officialStatusService.liveFor(null, user ? String(user._id) : null, device)).map((slide) => slide.title);

async function live(input: Parameters<typeof launch>[0]): Promise<string> {
  const id = await launch(input);
  await runAppTick();
  return id;
}

const plainPopup = (name = 'Plain popup') =>
  appPopupService.create({ name, image_url: 'https://x.test/a.jpg', start_at: new Date(Date.now() - DAY).toISOString(), end_at: new Date(Date.now() + DAY).toISOString() });

const plainStatus = (title = 'Plain status') =>
  officialStatusService.create({ title, media_url: 'https://x.test/a.jpg', media_type: 'IMAGE', caption: '', link_url: '', scope: 'GLOBAL', location_ids: [], expiry: 'NEVER', custom_expires_at: null, is_active: true });

describe('going live', () => {
  it('writes the popup the apps read, and everybody it is for has it', async () => {
    const asha = await member({ first_name: 'Asha' });
    const ends_at = new Date(Date.now() + 2 * DAY);
    const id = await live(popup({ ends_at: ends_at.toISOString(), popup: { image_url: 'https://x.test/p.jpg', cta_label: 'Go', cta_url: '/earn', close_button_enabled: false } }));

    expect(await AppPopupModel.find().lean()).toEqual([
      expect.objectContaining({ name: 'Diwali popup', image_url: 'https://x.test/p.jpg', cta_label: 'Go', cta_url: '/earn', close_button_enabled: false, enabled: true, end_at: ends_at, platform: 'BOTH', audience_type: 'ALL_USERS', campaign_id: id }),
    ]);
    const campaign = await campaignOf(id);
    expect(campaign).toMatchObject({ status: 'LIVE', sent_at: null, sent_count: 1, recipient_count: 1, links: [{ url: '/earn', kind: 'CTA' }], check: { total: 1, reachable: 1 } });
    expect(String(campaign.refs.popup_id)).toBe(String((await AppPopupModel.findOne().lean())?._id));
    expect(await rowOf(id, asha)).toMatchObject({ status: 'SENT', delivered_at: null, opened_at: null });
    expect((await rowOf(id, asha))?.sent_at).not.toBeNull();
  });

  it('writes the status the apps read', async () => {
    await member({ first_name: 'Asha' });
    const id = await live(status({ open_ended: true }));
    expect(await OfficialStatusModel.find().lean()).toEqual([
      expect.objectContaining({ title: 'Diwali status', media_url: 'https://ik.imagekit.io/duncit/diwali.mp4', media_type: 'VIDEO', caption: 'Happy Diwali', link_url: '/pod-ideas', expires_at: null, is_active: true, campaign_id: id }),
    ]);
    const campaign = await campaignOf(id);
    expect(campaign).toMatchObject({ status: 'LIVE', ends_at: null, open_ended: true, links: [{ url: '/pod-ideas', kind: 'LINK' }] });
    expect(campaign.refs.status_id).not.toBeNull();
  });

  it('is made by the account that made the campaign, when there is one', async () => {
    await member({ first_name: 'Asha' });
    await live(popup());
    expect(String((await AppPopupModel.findOne().lean())?.created_by)).toBe(OWNER);

    const id = await launch(status());
    await AppCampaignModel.updateOne({ campaign_id: id }, { $set: { created_by: null } });
    await runAppTick();
    expect((await OfficialStatusModel.findOne().lean())?.created_by).toBeNull();
  });

  it('has nothing to open when no link was given', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await live(popup({ popup: { image_url: 'https://x.test/p.jpg' } }));
    expect((await campaignOf(id)).links).toEqual([]);
    expect((await AppPopupModel.findOne().lean())?.cta_url).toBe('');
    expect(await opens(asha)).toBe('Diwali popup');
  });

  it('is shown after a restart that came between going live and being written down', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await launch(popup());
    const cutOff = jest.spyOn(AppPopupModel, 'findOneAndUpdate').mockImplementationOnce(() => {
      throw new Error('cut off');
    });
    await runAppTick();
    expect(logs.server.error).toHaveBeenCalledWith('campaigns', 'appShow', expect.objectContaining({ campaign_id: id }));
    expect((await campaignOf(id)).status).toBe('LIVE');
    expect(await opens(asha)).toBeNull();

    cutOff.mockRestore();
    await runAppTick();
    expect(await opens(asha)).toBe('Diwali popup');
    await runAppTick();
    expect(await AppPopupModel.countDocuments()).toBe(1);
  });

  it('shows nothing when there is nothing to show', async () => {
    await member({ first_name: 'Asha' });
    const id = await launch(status());
    await AppCampaignModel.updateOne({ campaign_id: id }, { $set: { 'content.status': null } });
    await runAppTick();
    expect(await OfficialStatusModel.countDocuments()).toBe(0);
    expect(logs.server.error).toHaveBeenCalledWith('campaigns', 'appShow', expect.objectContaining({ campaign_id: id }));
  });

  it('never starts once its end has passed', async () => {
    await member({ first_name: 'Asha' });
    const id = await launch(popup({ ends_at: new Date(Date.now() + DAY).toISOString() }), new Date(Date.now() + DAY / 2));
    // The server was away for the whole of it.
    await AppCampaignModel.updateOne({ campaign_id: id }, { $set: { scheduled_at: new Date(Date.now() - 2 * DAY), ends_at: new Date(Date.now() - DAY) } });
    await runAppTick();
    expect(await campaignOf(id)).toMatchObject({ status: 'FAILED', error: 'It was due to end before it started' });
    expect(await AppPopupModel.countDocuments()).toBe(0);
  });

  it('is never shown when it was called off first', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await launch(popup());
    await cancelMessages(appEngine, id);
    await runAppTick();
    expect((await campaignOf(id)).status).toBe('CANCELLED');
    expect(await opens(asha)).toBeNull();
  });
});

describe('when it stops', () => {
  it('ends by itself, and is not given to anybody after', async () => {
    const asha = await member({ first_name: 'Asha' });
    const ends_at = new Date(Date.now() + DAY);
    const p = await live(popup({ ends_at: ends_at.toISOString() }));
    const s = await live(status({ ends_at: ends_at.toISOString() }));
    expect(await opens(asha)).toBe('Diwali popup');
    expect(await rail(asha)).toEqual(['Diwali status']);

    const after = new Date(ends_at.getTime() + 1_000);
    await runAppTick(after);
    for (const id of [p, s]) expect(await campaignOf(id)).toMatchObject({ status: 'ENDED', sent_at: after });
    expect(await AppPopupModel.findOne().lean()).toMatchObject({ enabled: false });
    expect(await OfficialStatusModel.findOne().lean()).toMatchObject({ is_active: false });
    expect(await opens(asha)).toBeNull();
    expect(await rail(asha)).toEqual([]);
  });

  it('goes on until somebody ends it, when that is what was asked', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await live(popup({ open_ended: true, ends_at: new Date(Date.now() + DAY).toISOString() }));
    expect((await AppPopupModel.findOne().lean())?.end_at.getUTCFullYear()).toBe(9999);
    await runAppTick(new Date(Date.now() + 400 * DAY));
    expect((await campaignOf(id)).status).toBe('LIVE');
    expect(await opens(asha)).toBe('Diwali popup');

    await endAppCampaign(id);
    expect((await campaignOf(id)).status).toBe('ENDED');
    expect(await opens(asha)).toBeNull();
    await expect(endAppCampaign(id)).rejects.toThrow('Only a campaign that is being shown can be ended');
    await expect(endAppCampaign('nothing')).rejects.toThrow('Campaign not found');
  });

  it('is shown for as many days as the settings say when it says nothing itself', async () => {
    await member({ first_name: 'Asha' });
    await updateCampaignSettings({ popup_days: 3 });
    const now = await campaignOf(await live(popup()));
    expect(now.ends_at).toEqual(new Date((now.prepared_at?.getTime() ?? 0) + 3 * DAY));
    expect(await AppPopupModel.findOne().lean()).toMatchObject({ end_at: now.ends_at });
  });

  it('counts those days from when it goes on air, as the settings are by then', async () => {
    await member({ first_name: 'Asha' });
    await updateCampaignSettings({ popup_days: 3 });
    const id = await launch(status(), new Date(Date.now() + DAY));
    expect((await campaignOf(id)).ends_at).toBeNull();
    await updateCampaignSettings({ popup_days: 5 });
    await AppCampaignModel.updateOne({ campaign_id: id }, { $set: { scheduled_at: new Date() } });
    await runAppTick();
    const now = await campaignOf(id);
    expect(now).toMatchObject({ status: 'LIVE', ends_at: new Date((now.prepared_at?.getTime() ?? 0) + 5 * DAY) });
    expect(await OfficialStatusModel.findOne().lean()).toMatchObject({ expires_at: now.ends_at });
  });

  it('is switched off when it was ended while it was being written down', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await launch(popup());
    const real = AppRecipientModel.countDocuments.bind(AppRecipientModel);
    jest.spyOn(AppRecipientModel, 'countDocuments').mockImplementationOnce(((filter: never) => {
      const counted = real(filter);
      return { then: (done: (value: number) => void, failed: (error: unknown) => void) => endAppCampaign(id).then(() => counted).then(done, failed) };
    }) as never);
    await runAppTick();
    expect((await campaignOf(id)).status).toBe('ENDED');
    expect(await AppPopupModel.findOne().lean()).toMatchObject({ enabled: false });
    expect(await opens(asha)).toBeNull();
  });

  it('goes on ending the others when one cannot be ended', async () => {
    await member({ first_name: 'Asha' });
    const ends_at = new Date(Date.now() + DAY).toISOString();
    const first = await live(popup({ ends_at }));
    const second = await live(status({ ends_at }));
    jest.spyOn(AppPopupModel, 'updateOne').mockImplementationOnce(() => {
      throw new Error('away');
    });
    await runAppTick(new Date(Date.now() + 2 * DAY));
    expect(logs.server.error).toHaveBeenCalledWith('campaigns', 'appEnd', expect.objectContaining({ campaign_id: first }));
    // The state is what decides, so it is not shown all the same.
    expect((await campaignOf(first)).status).toBe('ENDED');
    expect((await campaignOf(second)).status).toBe('ENDED');
  });
});

describe('who sees it', () => {
  it('only somebody it is for, and beside what was never a campaign', async () => {
    const asha = await member({ first_name: 'Asha', city: 'Pune' });
    const bilal = await member({ first_name: 'Bilal', city: 'Delhi' });
    await plainPopup();
    await plainStatus();
    const list = await memberList('Pune');
    await live(popup({ audience: { kind: 'LIST', list_id: list.id } }));
    await live(status({ audience: { kind: 'LIST', list_id: list.id } }));

    expect(await opens(asha)).toBe('Diwali popup');
    expect(await opens(bilal)).toBe('Plain popup');
    expect(await rail(asha)).toEqual(['Diwali status', 'Plain status']);
    expect(await rail(bilal)).toEqual(['Plain status']);
    // Nobody is signed in, so there is nobody it can be for.
    expect(await rail(null)).toEqual(['Plain status']);
    expect(await officialStatusService.liveFor(null, 'not-an-id', 'WEB')).toHaveLength(1);
  });

  it('gives the newest first, and the next once that one is closed', async () => {
    const asha = await member({ first_name: 'Asha' });
    await live(popup({ name: 'First popup' }));
    await plainPopup('Second popup');
    await live(popup({ name: 'Third popup' }));
    const third = await appPopupService.activeFor(String(asha._id), 'ANDROID', 'ANDROID');
    expect(third?.name).toBe('Third popup');
    expect(third?.campaign_id).toEqual(expect.any(String));
    await appPopupService.markSeen(String(asha._id), String(third?.id), 'ANDROID');
    const second = await appPopupService.activeFor(String(asha._id), 'ANDROID', 'ANDROID');
    expect(second).toMatchObject({ name: 'Second popup', campaign_id: null });
    await appPopupService.markSeen(String(asha._id), String(second?.id), 'ANDROID');
    expect(await opens(asha)).toBe('First popup');
  });

  it('only on the chosen devices, as the server tells them apart', async () => {
    const asha = await member({ first_name: 'Asha', platforms: ['WEB', 'IOS'] });
    await live(popup({ devices: ['IOS'] }));
    await live(status({ devices: ['WEB', 'ANDROID'] }));
    expect(await opens(asha, 'IOS')).toBe('Diwali popup');
    expect(await opens(asha, 'WEB')).toBeNull();
    expect(await rail(asha, 'WEB')).toEqual(['Diwali status']);
    expect(await rail(asha, 'IOS')).toEqual([]);
    // A caller that does not say what it is sees only what is for every device.
    expect(await opens(asha, null)).toBeNull();
    expect(await rail(asha, null)).toEqual([]);
  });

  it('a caller on no known device too when it is for every device, without it counting as having got there', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await live(popup());
    expect(await opens(asha, null)).toBe('Diwali popup');
    expect((await rowOf(id, asha))?.delivered_at).toBeNull();
    expect((await campaignOf(id)).delivered_count).toBe(0);
  });

  it('counts somebody as reached the first time their app is handed it, once', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await live(status());
    await rail(asha, 'IOS');
    const reached = (await rowOf(id, asha))?.delivered_at;
    expect(reached).not.toBeNull();
    await rail(asha, 'WEB');
    expect((await rowOf(id, asha))?.delivered_at).toEqual(reached);
    expect(await campaignOf(id)).toMatchObject({ delivered_count: 1, opened_count: 0 });
    expect((await events(id)).map((event) => [event.kind, event.platform])).toEqual([['DELIVERED', 'IOS']]);
  });

  it('is shown all the same when that cannot be kept', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await live(status());
    jest.spyOn(AppRecipientModel.collection, 'updateOne').mockRejectedValueOnce(new Error('rows are away') as never);
    expect(await rail(asha)).toEqual(['Diwali status']);
    expect(logs.server.error).toHaveBeenCalledWith('campaigns', 'appTracking', expect.objectContaining({ campaign_id: id }));
  });
});

describe('who starts to while it is live', () => {
  it('anybody who signs up, when it is for everybody', async () => {
    const asha = await member({ first_name: 'Asha' });
    const id = await live(popup());
    const late = await member({ first_name: 'Late' });
    expect(await opens(late)).toBe('Diwali popup');
    expect(await rowOf(id, late)).toMatchObject({ status: 'SENT', person_type: 'USER', name: 'Late', channel: 'POPUP', open_count: 0, push_devices: [] });
    expect(await campaignOf(id)).toMatchObject({ sent_count: 2, recipient_count: 2, skipped_count: 0, check: { total: 2, reachable: 2 } });
    expect(await opens(asha)).toBe('Diwali popup');
    expect(await rowsOf(id)).toHaveLength(2);
  });

  it('whoever comes to match a live or a growing list; a fixed one gains nobody', async () => {
    const asha = await member({ first_name: 'Asha', city: 'Pune' });
    const bilal = await member({ first_name: 'Bilal', city: 'Delhi' });
    const filters = [{ field: 'city', op: 'eq', value: 'Pune' }];
    const lists = await Promise.all(['LIVE', 'GROWING', 'FIXED'].map((mode) => audienceListService.create({ name: `${mode} list`, owner: 'Asha', filters, mode })));
    for (const list of lists) await live(status({ name: list.name, audience: { kind: 'LIST', list_id: list.id } }));
    expect(await rail(asha)).toEqual(['FIXED list', 'GROWING list', 'LIVE list']);
    expect(await rail(bilal)).toEqual([]);

    await UserModel.updateOne({ _id: bilal._id }, { $set: { 'profile.city': 'Pune' } });
    await audienceListService.growAll();
    expect(await rail(bilal)).toEqual(['GROWING list', 'LIVE list']);
  });

  it('somebody it left out for using none of the devices, once they do — and they are no longer left out', async () => {
    const asha = await member({ first_name: 'Asha', platforms: ['WEB'] });
    await member({ first_name: 'Bilal', platforms: ['IOS'] });
    const id = await live(popup({ devices: ['IOS'] }));
    expect(await campaignOf(id)).toMatchObject({ sent_count: 1, skipped_count: 1, check: { total: 2, reachable: 1 } });
    expect(await opens(asha, 'WEB')).toBeNull();

    expect(await opens(asha, 'IOS')).toBe('Diwali popup');
    expect(await campaignOf(id)).toMatchObject({ sent_count: 2, skipped_count: 0, recipient_count: 2, check: { total: 2, reachable: 2 } });
    expect((await rowsOf(id)).map((row) => [row.name, row.status])).toEqual([['Asha', 'SENT'], ['Bilal', 'SENT']]);
  });

  it('nobody in a list it leaves out, nobody whose account is closed, and nobody through a caller that is no app', async () => {
    await member({ first_name: 'Asha' });
    const out = await memberList('Delhi', 'Delhi people');
    const id = await live(popup({ audience: { kind: 'ALL_USERS', exclude_list_ids: [out.id] } }));
    const left = await member({ first_name: 'Left', city: 'Delhi' });
    const closed = await member({ first_name: 'Closed', status: 'SUSPENDED' });
    const late = await member({ first_name: 'Late' });
    expect(await opens(left)).toBeNull();
    expect(await opens(left)).toBeNull();
    expect(await opens(closed)).toBeNull();
    expect(await opens({ _id: new Types.ObjectId() })).toBeNull();
    expect(await opens(late, null)).toBeNull();
    expect(await opens(late)).toBe('Diwali popup');
    expect((await rowsOf(id)).map((row) => row.name)).toEqual(['Asha', 'Late']);
  });

  it('reads the lists left out again after a while', async () => {
    await member({ first_name: 'Asha' });
    const out = await memberList('Delhi', 'Delhi people');
    await live(popup({ audience: { kind: 'ALL_USERS', exclude_list_ids: [out.id] } }));
    const late = await member({ first_name: 'Late', city: 'Delhi' });
    expect(await opens(late)).toBeNull();
    await UserModel.updateOne({ _id: late._id }, { $set: { 'profile.city': 'Pune' } });
    // Still as it was read a moment ago.
    expect(await opens(late)).toBeNull();

    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 6 * 60_000);
    expect(await opens(late)).toBe('Diwali popup');
  });

  it('leaves the same people out however many campaigns do, keeping only so many readings', async () => {
    await member({ first_name: 'Asha' });
    const out = await memberList('Delhi', 'Delhi people');
    for (let i = 0; i < 33; i += 1) await launch(status({ audience: { kind: 'ALL_USERS', exclude_list_ids: [out.id] } }));
    await runAppTick();
    const late = await member({ first_name: 'Late' });
    const left = await member({ first_name: 'Left', city: 'Delhi' });
    expect(await rail(late)).toHaveLength(33);
    expect(await rail(left)).toEqual([]);
  }, 30_000);

  it('nobody when the lists cannot be read, and the app still opens', async () => {
    const asha = await member({ first_name: 'Asha' });
    const out = await memberList('Delhi', 'Delhi people');
    const id = await live(status({ audience: { kind: 'ALL_USERS', exclude_list_ids: [out.id] } }));
    await plainStatus();
    await audienceListService.remove(out.id);
    const late = await member({ first_name: 'Late' });
    expect(await rail(late)).toEqual(['Plain status']);
    expect(logs.server.error).toHaveBeenCalledWith('campaigns', 'appJoin', expect.objectContaining({ campaign_id: id }));
    expect(await rail(asha)).toEqual(['Plain status', 'Diwali status']);
  });

  it('one row, however many times they open the app at once', async () => {
    await member({ first_name: 'Asha' });
    const id = await live(status());
    const late = await member({ first_name: 'Late' });
    const all = await Promise.all(Array.from({ length: 6 }, () => rail(late)));
    expect(all.every((titles) => titles.length === 1)).toBe(true);
    expect(await AppRecipientModel.countDocuments({ campaign_id: id, slot: String(late._id) })).toBe(1);
    expect(await campaignOf(id)).toMatchObject({ sent_count: 2, delivered_count: 1 });
  });

  it('has an answer for the same moment in another process, and passes on anything else that goes wrong', async () => {
    await member({ first_name: 'Asha' });
    const id = await live(status());
    const late = await member({ first_name: 'Late' });
    const write = jest.spyOn(AppRecipientModel, 'bulkWrite');
    write.mockRejectedValueOnce(Object.assign(new Error('E11000'), { code: 11000 }) as never);
    // The other process holds the slot and has not been seen to write it yet.
    expect(await rail(late)).toEqual([]);
    write.mockRejectedValueOnce(new Error('no room') as never);
    expect(await rail(late)).toEqual([]);
    expect(logs.server.error).toHaveBeenCalledWith('campaigns', 'appJoin', expect.objectContaining({ campaign_id: id }));
    expect(await rail(late)).toEqual(['Diwali status']);
  });
});

describe('a list of leads', () => {
  const leadList = (over: { mode?: string; name?: string } = {}) => audienceListService.createCrm({ name: 'Venue leads', owner: 'Asha', definition: define(['VENUE_LEAD']), ...over });
  const lead = (name: string, email: string) => venue(name, { contacts: [contact({ name, email })] });
  const later = () => new Date(Date.now() + 11 * 60_000);

  it('is shown to the accounts behind its leads, and a lead with none is never touched', async () => {
    const asha = await member({ first_name: 'Asha', email: 'asha@x.com' });
    const other = await member({ first_name: 'Other' });
    await lead('Clay Studio', 'asha@x.com');
    await lead('Clay Annexe', 'asha@x.com');
    await lead('No account', 'nobody@x.com');
    const list = await leadList();
    const id = await live(popup({ audience: { kind: 'LIST', list_id: list.id } }));
    expect(await opens(asha)).toBe('Diwali popup');
    expect(await opens(other)).toBeNull();
    expect((await rowsOf(id)).map((row) => [row.person_type, row.status, row.reason_code, row.user_id !== null])).toEqual(
      expect.arrayContaining([
        ['VENUE_LEAD', 'SENT', '', true],
        ['VENUE_LEAD', 'SKIPPED', 'DUPLICATE', true],
        ['VENUE_LEAD', 'SKIPPED', 'NO_ACCOUNT', false],
      ])
    );
    // Without the gate, a list of leads is nobody's.
    expect(await AppPopupModel.findOne().lean()).toMatchObject({ audience_type: 'AUDIENCE_LIST' });
  });

  it('is looked through again for leads that joined it, or got an account since', async () => {
    const asha = await member({ first_name: 'Asha', email: 'asha@x.com' });
    await lead('Clay Studio', 'asha@x.com');
    await lead('Slow Studio', 'slow@x.com');
    const list = await leadList();
    const id = await live(status({ audience: { kind: 'LIST', list_id: list.id } }));
    expect(await campaignOf(id)).toMatchObject({ sent_count: 1, skipped_count: 1 });

    const slow = await member({ first_name: 'Slow', email: 'slow@x.com' });
    const fresh = await member({ first_name: 'Fresh', email: 'fresh@x.com' });
    await lead('Fresh Studio', 'fresh@x.com');
    // Too soon to look again, and not from the app: that would read the whole list on every launch.
    await runAppTick();
    expect(await rail(slow)).toEqual([]);

    await runAppTick(later());
    for (const person of [asha, slow, fresh]) expect(await rail(person)).toEqual(['Diwali status']);
    expect(await campaignOf(id)).toMatchObject({ sent_count: 3, skipped_count: 0, recipient_count: 3, check: { total: 3, reachable: 3 } });
    expect((await rowsOf(id)).every((row) => row.status === 'SENT' && row.person_type === 'VENUE_LEAD')).toBe(true);

    // Nothing new is nothing to write.
    await runAppTick(new Date(later().getTime() + 11 * 60_000));
    expect(await campaignOf(id)).toMatchObject({ sent_count: 3, skipped_count: 0 });
  });

  it('gains nobody when it is fixed', async () => {
    await member({ first_name: 'Asha', email: 'asha@x.com' });
    await lead('Clay Studio', 'asha@x.com');
    await lead('Slow Studio', 'slow@x.com');
    const list = await leadList({ mode: 'FIXED' });
    await live(status({ audience: { kind: 'LIST', list_id: list.id } }));
    const slow = await member({ first_name: 'Slow', email: 'slow@x.com' });
    await runAppTick(later());
    expect(await rail(slow)).toEqual([]);
  });

  it('goes on being shown when it cannot be looked through', async () => {
    const asha = await member({ first_name: 'Asha', email: 'asha@x.com' });
    await lead('Clay Studio', 'asha@x.com');
    const list = await leadList();
    const id = await live(status({ audience: { kind: 'LIST', list_id: list.id } }));
    await audienceListService.remove(list.id);
    await runAppTick(later());
    expect(logs.server.error).toHaveBeenCalledWith('campaigns', 'appRefresh', expect.objectContaining({ campaign_id: id }));
    expect(await rail(asha)).toEqual(['Diwali status']);
  });
});

describe('what the older screens may do with it', () => {
  const input = { name: 'Other', image_url: 'https://x.test/a.jpg', start_at: new Date().toISOString(), end_at: new Date(Date.now() + DAY).toISOString() };

  it('a campaign’s popup and status are changed and ended with their campaign; any other is as it was', async () => {
    await member({ first_name: 'Asha' });
    await live(popup());
    await live(status());
    const shown = await AppPopupModel.findOne().lean();
    const slide = await OfficialStatusModel.findOne().lean();
    const refused = { extensions: { code: 'BAD_USER_INPUT' } };
    await expect(appPopupService.update(String(shown?._id), input)).rejects.toMatchObject({ message: 'This popup belongs to a campaign. End or delete it from Campaigns.', ...refused });
    await expect(appPopupService.remove(String(shown?._id))).rejects.toMatchObject(refused);
    await expect(officialStatusService.remove(String(slide?._id))).rejects.toMatchObject({ message: 'This status belongs to a campaign. End or delete it from Campaigns.', ...refused });
    await expect(officialStatusService.update(String(slide?._id), { title: 'x' } as never)).rejects.toMatchObject(refused);

    const plain = await plainPopup();
    expect(await appPopupService.update(plain.id, input)).toMatchObject({ name: 'Other', campaign_id: null });
    expect(await appPopupService.remove(plain.id)).toBe(true);
    expect((await appPopupService.table()).rows).toEqual([expect.objectContaining({ name: 'Diwali popup', campaign_id: expect.any(String) })]);
    expect((await officialStatusService.table()).rows).toEqual([expect.objectContaining({ title: 'Diwali status', campaign_id: expect.any(String) })]);
  });
});
