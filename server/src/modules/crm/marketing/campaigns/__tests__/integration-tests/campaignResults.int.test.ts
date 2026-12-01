jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
const mockStop = jest.fn();
const mockStart = jest.fn((_job: unknown) => mockStop);
jest.mock('@utils/clusterJob', () => ({ startClusterJob: (job: unknown) => mockStart(job) }));

import mongoose, { Types } from 'mongoose';
import type { ClusterJob } from '@utils/clusterJob';
import { UserModel } from '@modules/access/user/user.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { contact, venue } from '../../../crmAudience/__tests__/fixtures';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from '../../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../../marketing.model';
import { WaCampaignModel } from '../../../waCampaign.model';
import { WaCampaignRecipientModel } from '../../../waCampaignRecipient.model';
import { conversionsOf, type Clicker } from '../../campaignConversions';
import type { CampaignChannel } from '../../campaign.types';
import { campaignDashboard } from '../../campaignDashboard';
import { CampaignEventModel } from '../../campaignEvent.model';
import { accountNames } from '../../campaignNames';
import { CampaignSettingsModel, SETTINGS_DEFAULTS } from '../../campaignSettings.model';
import { campaignSettings, forgetCampaignSettings, updateCampaignSettings } from '../../campaignSettings.service';
import { campaignsTable } from '../../campaignService';
import { closeOrphans, runConversionTick, startCampaignJobs } from '../../campaignTick';
import * as emailTickModule from '../../campaignEngine';
import { MarketingSocialCampaignModel } from '../../social/socialCampaign.model';
import { ago, member } from '../helpers';

/** What a campaign brought in, the dashboard over all of them, its settings, and the clocks behind it. */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => forgetCampaignSettings());
afterEach(() => jest.restoreAllMocks());

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const booked = (user_id: Types.ObjectId, joined_at: Date, status = 'JOINED') =>
  PodMemberModel.collection.insertOne({ pod_id: new Types.ObjectId(), user_id, joined_at, status, seats: 1 } as never);
const paid = (user_id: Types.ObjectId, paid_at: Date, total: number, over: Record<string, unknown> = {}) =>
  PaymentModel.collection.insertOne({ payment_id: String(new Types.ObjectId()), user_id, paid_at, total, status: 'SUCCESS', target_type: 'POD', ...over } as never);
const joinedAt = (user_id: Types.ObjectId, at: Date) => UserModel.collection.updateOne({ _id: user_id }, { $set: { 'metadata.created_at': at } });

describe('what a click led to', () => {
  const click = (over: Partial<Clicker>): Clicker => ({ row_id: new Types.ObjectId(), person_type: 'USER', person_id: null, clicked_at: ago(5 * DAY), ...over });

  it('a booking and what was paid for it inside the window, counted once', async () => {
    const ana = await member();
    const one = click({ person_id: ana._id });
    await booked(ana._id, ago(4 * DAY));
    await paid(ana._id, ago(4 * DAY - MINUTE), 499.5);
    // Not a booking any more, not paid for, before the click, and after the window.
    await booked(ana._id, ago(3 * DAY), 'BACKED_OUT');
    await paid(ana._id, ago(3 * DAY), 900, { status: 'FAILED' });
    await booked(ana._id, ago(6 * DAY));
    const late = click({ person_id: ana._id, clicked_at: ago(20 * DAY) });
    const found = await conversionsOf([one, late], 7);
    expect([...found.keys()]).toEqual([one.row_id.toHexString()]);
    expect(found.get(one.row_id.toHexString())).toEqual({ conversions: 1, revenue: 499.5, converted_at: expect.any(Date) });
  });

  it('anything else that was bought is a conversion of its own, and the first is when it happened', async () => {
    const ana = await member();
    const one = click({ person_id: ana._id });
    const first = ago(4 * DAY);
    await paid(ana._id, first, 100.1, { target_type: 'GIFT_CARD' });
    await paid(ana._id, ago(3 * DAY), 200.2, { target_type: 'PRODUCT' });
    expect((await conversionsOf([one], 7)).get(one.row_id.toHexString())).toEqual({ conversions: 2, revenue: 300.3, converted_at: first });
  });

  it('a lead converts by signing up, and by what its account did; an account that was there before does not count as a sign-up', async () => {
    const at = ago(4 * DAY);
    const fresh = await member({ email: 'fresh@x.com' });
    await joinedAt(fresh._id, at);
    const known = await member({ email: 'known@x.com' });
    await joinedAt(known._id, ago(90 * DAY));
    const lead = await venue('Fresh', { contacts: [contact({ email: 'fresh@x.com' })] });
    const old = await venue('Known', { contacts: [contact({ email: 'known@x.com' })] });
    const none = await venue('None', { contacts: [contact({ email: 'none@x.com' })] });
    const clicks = [lead, old, none].map((one) => click({ person_type: 'VENUE_LEAD', person_id: one._id }));
    await booked(known._id, ago(2 * DAY));
    const found = await conversionsOf(clicks, 7);
    expect(clicks.map((one) => found.get(one.row_id.toHexString()) ?? null)).toEqual([
      { conversions: 1, revenue: 0, converted_at: expect.any(Date) },
      { conversions: 1, revenue: 0, converted_at: expect.any(Date) },
      null,
    ]);
  });

  it('nobody known is nothing', async () => {
    expect((await conversionsOf([click({ person_type: 'SUBSCRIBER' }), click({}), click({ person_type: 'VENUE_LEAD', person_id: new Types.ObjectId() })], 7)).size).toBe(0);
  });
});

describe('what campaigns brought in', () => {
  const emailClick = async (campaign_id: string, person_id: Types.ObjectId | null) =>
    EmailCampaignRecipientModel.create({ campaign_id, key: String(new Types.ObjectId()), slot: String(new Types.ObjectId()), person_type: person_id ? 'USER' : 'SUBSCRIBER', person_id, status: 'SENT', clicked_at: ago(2 * DAY) });
  const email = (campaign_id: string, over: Record<string, unknown> = {}) =>
    MarketingCampaignModel.create({ campaign_id, name: campaign_id, audience: 'ALL_USERS', subject: 'Hi there', mjml: 'x', status: 'SENT', started_at: ago(3 * DAY), unique_click_count: 1, ...over });

  it('is read again hourly while it can still change, for email and WhatsApp, onto the person and the campaign', async () => {
    const ana = await member();
    await booked(ana._id, ago(DAY));
    await paid(ana._id, ago(DAY), 250);
    await email('mail');
    const row = await emailClick('mail', ana._id);
    await emailClick('mail', null);
    await WaCampaignModel.create({ campaign_id: 'wa', name: 'wa', wa_campaign_name: 'x', audience: 'ALL_USERS', status: 'SENT', started_at: ago(3 * DAY), unique_click_count: 1 });
    await WaCampaignRecipientModel.create({ campaign_id: 'wa', slot: '1', destination: '919876500001', person_type: 'USER', person_id: ana._id, status: 'SENT', clicked_at: ago(2 * DAY) });
    await WaCampaignRecipientModel.create({ campaign_id: 'wa', slot: '2', destination: '919876500002', person_type: null, status: 'SENT', clicked_at: ago(2 * DAY) });
    await email('quiet');
    await emailClick('quiet', await member().then((one) => one._id));
    const at = new Date();
    await runConversionTick(at);
    expect(await MarketingCampaignModel.findOne({ campaign_id: 'mail' }).lean()).toMatchObject({ conversions: 1, revenue: 250, conversions_at: at });
    expect(await MarketingCampaignModel.findOne({ campaign_id: 'quiet' }).lean()).toMatchObject({ conversions: 0, revenue: 0, conversions_at: at });
    expect(await WaCampaignModel.findOne({ campaign_id: 'wa' }).lean()).toMatchObject({ conversions: 1, revenue: 250 });
    expect(await EmailCampaignRecipientModel.findById(row._id).lean<EmailCampaignRecipientDoc>()).toMatchObject({ conversions: 1, revenue: 250, converted_at: expect.any(Date) });

    // Read again an hour later, not before, and never once its window is past.
    await booked(ana._id, ago(MINUTE));
    await runConversionTick(new Date(at.getTime() + 30 * MINUTE));
    expect(await MarketingCampaignModel.findOne({ campaign_id: 'mail' }).lean()).toMatchObject({ conversions: 1 });
    await runConversionTick(new Date(at.getTime() + 61 * MINUTE));
    expect(await MarketingCampaignModel.findOne({ campaign_id: 'mail' }).lean()).toMatchObject({ conversions: 2 });
    await email('old', { started_at: ago(15 * DAY) });
    await runConversionTick(at);
    expect(await MarketingCampaignModel.findOne({ campaign_id: 'old' }).lean()).toMatchObject({ conversions_at: null });
  });

  it('one that cannot be read holds up no other', async () => {
    const ana = await member();
    await booked(ana._id, ago(DAY));
    await email('broken', { conversions_at: ago(3 * DAY) });
    await email('fine', { conversions_at: ago(2 * DAY) });
    await emailClick('fine', ana._id);
    const find = jest.spyOn(EmailCampaignRecipientModel, 'find').mockImplementationOnce(() => {
      throw new Error('no database');
    });
    await runConversionTick();
    expect(find).toHaveBeenCalledTimes(2);
    expect(await MarketingCampaignModel.findOne({ campaign_id: 'fine' }).lean()).toMatchObject({ conversions: 1 });
  });
});

describe('the dashboard', () => {
  const email = (campaign_id: string, over: Record<string, unknown> = {}) =>
    MarketingCampaignModel.create({ campaign_id, name: campaign_id, audience: 'ALL_USERS', subject: 'Hi there', mjml: 'x', status: 'SENT', engine: 2, started_at: ago(2 * DAY), ...over });
  const wa = (campaign_id: string, over: Record<string, unknown> = {}) =>
    WaCampaignModel.create({ campaign_id, name: campaign_id, wa_campaign_name: 'x', audience: 'ALL_USERS', status: 'SENT', engine: 2, started_at: ago(2 * DAY), ...over });
  const range = { from: ago(7 * DAY).toISOString(), to: new Date().toISOString(), channels: ['EMAIL', 'WHATSAPP'] as const };

  it('adds up what went out, against the same time before it, by channel, with the best first', async () => {
    await email('best', { sent_count: 100, unique_open_count: 50, unique_click_count: 20, unsubscribe_count: 1, conversions: 4, revenue: 100.555, check: { total: 120, reachable: 110, skips: [], at: new Date() }, skipped_count: 10, failed_count: 2 });
    await email('opened', { sent_count: 10, unique_open_count: 3 });
    await email('silent', { sent_count: 10 });
    await wa('wa', { sent_count: 10, delivered_count: 10, read_count: 5, replied_count: 2, unique_click_count: 1, msg_rate: 1.005 });
    await email('before', { sent_count: 7, started_at: ago(9 * DAY) });
    await email('long ago', { sent_count: 7, started_at: ago(30 * DAY) });
    await CampaignEventModel.create({ channel: 'EMAIL', campaign_id: 'best', kind: 'OPENED', source: 'PIXEL', at: ago(DAY) });
    await CampaignEventModel.create({ channel: 'EMAIL', campaign_id: 'long ago', kind: 'OPENED', source: 'PIXEL', at: ago(DAY) });
    const board = await campaignDashboard(range);
    expect(board.totals).toEqual({
      campaigns: 4,
      reachable: 110,
      sent: 130,
      delivered: 130,
      opened: 58,
      clicked: 21,
      replied: 2,
      unsubscribed: 1,
      skipped: 10,
      failed: 2,
      conversions: 4,
      revenue: 100.56,
      cost: 10.05,
      delivery_rate: 1,
      open_rate: 0.4462,
      click_rate: 0.1615,
      unsubscribe_rate: 0.0077,
      conversion_rate: 0.1905,
    });
    expect(board.previous).toMatchObject({ campaigns: 1, sent: 7, open_rate: 0, conversion_rate: 0 });
    expect(board.by_channel.map(({ channel, campaigns }) => [channel, campaigns])).toEqual([['EMAIL', 3], ['WHATSAPP', 1]]);
    expect(board.top.map((one) => one.id)).toEqual(['best', 'wa', 'opened']);
    expect(board.timeline).toHaveLength(1);
    expect(board.heatmap).toHaveLength(1);
    expect(board.currency).toBe('₹');
    expect((await campaignDashboard({ ...range, channels: ['WHATSAPP'] })).by_channel).toHaveLength(1);
  });

  it('adds posts up beside messages, and never makes them part of a rate', async () => {
    await email('mail', { sent_count: 100, unique_open_count: 50, unique_click_count: 20, conversions: 5 });
    await MarketingSocialCampaignModel.create({
      campaign_id: 'post',
      channel: 'INSTAGRAM',
      name: 'post',
      status: 'SENT',
      started_at: ago(2 * DAY),
      accounts: [{ account_id: 'a1', name: 'Duncit', followers: 900 }],
      sent_count: 2,
      figures: { reach: 400, views: 700 },
      unique_click_count: 40,
      conversions: 4,
    });
    const board = async (...channels: CampaignChannel[]) => (await campaignDashboard({ ...range, channels })).totals;
    const both = await board('EMAIL', 'INSTAGRAM');
    expect(both).toMatchObject({ campaigns: 2, sent: 102, opened: 450, clicked: 60, conversions: 9 });
    expect(both).toMatchObject({ delivery_rate: 1, open_rate: 0.5, click_rate: 0.2, conversion_rate: 0.25 });
    expect(await board('INSTAGRAM')).toMatchObject({ opened: 400, delivery_rate: 0, open_rate: 0, click_rate: 0.1, unsubscribe_rate: 0, conversion_rate: 0.1 });
    // Its followers are not people waiting to be written to.
    const [post] = (await campaignsTable(['INSTAGRAM'])).rows;
    expect(post.stats).toMatchObject({ reachable: 900, sent: 2, pending: 0 });
  });

  it('says what is coming, going out, waiting on somebody, and unfinished', async () => {
    await email('tomorrow', { status: 'SCHEDULED', scheduled_at: ago(-DAY), started_at: null });
    await wa('tonight', { status: 'SCHEDULED', scheduled_at: ago(-60 * MINUTE), started_at: null });
    await MarketingCampaignModel.collection.insertOne({ campaign_id: 'no time', name: 'no time', channel: 'EMAIL', audience: 'ALL_USERS', subject: 'x', mjml: 'x', status: 'SCHEDULED', scheduled_at: null, recipient_count: 0, open_count: 0, click_count: 0, created_at: new Date(), updated_at: new Date() } as never);
    await email('going', { status: 'SENDING' });
    await wa('stopped', { status: 'PAUSED' });
    await email('failed', { status: 'FAILED' });
    await email('draft', { status: 'DRAFT', started_at: null });
    const board = await campaignDashboard(range);
    expect(board.upcoming.map((one) => one.id)).toEqual(['no time', 'tonight', 'tomorrow']);
    expect(board.running.map((one) => one.id)).toEqual(['going']);
    expect(board.attention.map((one) => one.id).sort()).toEqual(['failed', 'stopped']);
    expect(board.drafts).toBe(1);
    expect(board.top).toEqual([]);
  });

  it.each([
    ['yesterday', new Date().toISOString()],
    [new Date().toISOString(), ago(DAY).toISOString()],
    [ago(400 * DAY).toISOString(), new Date().toISOString()],
  ])('%s to %s is not a range', async (from, to) => {
    await expect(campaignDashboard({ from, to, channels: ['EMAIL'] })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('a window with nothing in it is zeroes, not an error', async () => {
    const board = await campaignDashboard(range);
    expect(board.totals).toMatchObject({ campaigns: 0, sent: 0, delivery_rate: 0 });
    expect([board.by_channel, board.timeline, board.heatmap, board.top]).toEqual([[], [], [], []]);
  });
});

describe('the settings', () => {
  it('are the defaults until they are saved, and one added since is its default', async () => {
    expect(await campaignSettings()).toEqual(SETTINGS_DEFAULTS);
    await CampaignSettingsModel.collection.insertOne({ singleton_key: 'campaigns', email_per_minute: 30, popup_days: null } as never);
    forgetCampaignSettings();
    expect(await campaignSettings()).toEqual({ ...SETTINGS_DEFAULTS, email_per_minute: 30 });
    // Saved over the ones that were there, and found again every time after.
    expect(await updateCampaignSettings({ popup_days: 3 })).toEqual({ ...SETTINGS_DEFAULTS, email_per_minute: 30, popup_days: 3 });
    forgetCampaignSettings();
    expect(await campaignSettings()).toMatchObject({ email_per_minute: 30, popup_days: 3 });
    expect(await CampaignSettingsModel.countDocuments()).toBe(1);
  });

  it('are saved one or many at a time, and read again at once', async () => {
    expect(await updateCampaignSettings({ quiet_enabled: true, quiet_from: '22:30' })).toMatchObject({ quiet_enabled: true, quiet_from: '22:30', quiet_to: '09:00' });
    expect(await updateCampaignSettings({ email_reply_to: 'a@b.co', email_test_to: ['t@x.com'], app_devices: ['IOS'], whatsapp_low_wallet: 0 })).toMatchObject({
      quiet_enabled: true,
      email_reply_to: 'a@b.co',
      email_test_to: ['t@x.com'],
      app_devices: ['IOS'],
      whatsapp_low_wallet: 0,
    });
    expect(await updateCampaignSettings({ email_reply_to: '' })).toMatchObject({ email_reply_to: '' });
    expect(await CampaignSettingsModel.countDocuments()).toBe(1);
  });

  it('are read for a moment before they are read again', async () => {
    await campaignSettings();
    await CampaignSettingsModel.collection.insertOne({ singleton_key: 'campaigns', email_per_minute: 30 } as never);
    expect((await campaignSettings()).email_per_minute).toBe(SETTINGS_DEFAULTS.email_per_minute);
    const at = Date.now() + 16_000;
    jest.spyOn(Date, 'now').mockReturnValue(at);
    expect((await campaignSettings()).email_per_minute).toBe(30);
  });

  it.each<[unknown, string]>([
    [{ quiet_from: '9:00' }, 'quiet_from'],
    [{ quiet_to: '24:00' }, 'quiet_to'],
    [{ attribution_days: 0 }, 'attribution_days'],
    [{ email_per_minute: 1.5 }, 'email_per_minute'],
    [{ email_reply_to: 'nobody' }, 'email_reply_to'],
    [{ email_test_to: ['x'] }, 'email_test_to.0'],
    [{ app_devices: [] }, 'app_devices'],
    [{ app_devices: ['TV'] }, 'app_devices.0'],
    [{ whatsapp_low_wallet: -1 }, 'whatsapp_low_wallet'],
    [{ social_sync_hours: 200 }, 'social_sync_hours'],
    [{ made_up: true }, ''],
    ['nothing', ''],
  ])('%j is refused at %p', async (input, field) => {
    await expect(updateCampaignSettings(input)).rejects.toMatchObject({ message: expect.stringMatching(field ? new RegExp(`^${field}: `) : /^Settings: /), extensions: { code: 'BAD_USER_INPUT', field } });
    expect(await CampaignSettingsModel.countDocuments()).toBe(0);
  });
});

describe('names', () => {
  it('are looked up once each, and an id that is not one is nobody', async () => {
    const ana = await member({ first_name: 'Ana', last_name: 'Rao' });
    const bare = new Types.ObjectId();
    await UserModel.collection.insertOne({ _id: bare } as never);
    expect([...(await accountNames([ana._id, String(ana._id), bare, null, 'x']))]).toEqual(expect.arrayContaining([[String(ana._id), 'Ana Rao'], [String(bare), '']]));
    expect((await accountNames([null, 'x'])).size).toBe(0);
  });
});

describe('the clocks', () => {
  it('run one process at a time, each its own job, and stop together', async () => {
    const stop = startCampaignJobs();
    const jobs = mockStart.mock.calls.map(([job]) => job as ClusterJob);
    expect(jobs.map(({ component, operation }) => [component, operation])).toEqual(expect.arrayContaining([
      ['campaigns', 'email'],
      ['campaigns', 'whatsapp'],
      ['campaigns', 'whatsappOutcomes'],
      ['campaigns', 'conversions'],
      ['campaigns', 'orphans'],
      ['campaigns', 'app'],
      ['campaigns', 'social'],
    ]));
    const tick = jest.spyOn(emailTickModule, 'runEngineTick').mockResolvedValue(undefined);
    for (const job of jobs) await expect(job.run()).resolves.not.toThrow();
    expect(tick.mock.calls.map(([engine, ms]) => [engine.channel, ms])).toEqual([['EMAIL', 10_000], ['WHATSAPP', 10_000]]);
    stop();
    expect(mockStop).toHaveBeenCalledTimes(jobs.length);
  });

  it('what an older engine left half-sent is over after an hour, on both channels', async () => {
    await MarketingCampaignModel.create({ campaign_id: 'mail', name: 'Mail', audience: 'ALL_USERS', subject: 'Hi', mjml: 'x', status: 'SENDING' });
    await WaCampaignModel.create({ campaign_id: 'wa', name: 'Wa', wa_campaign_name: 'x', audience: 'ALL_USERS', status: 'SENDING' });
    expect(await closeOrphans()).toBe(0);
    expect(await closeOrphans(new Date(Date.now() + 2 * 60 * MINUTE))).toBe(2);
    expect(await WaCampaignModel.findOne({ campaign_id: 'wa' }).lean()).toMatchObject({ status: 'FAILED', error: 'Interrupted by a server restart' });
  });
});
