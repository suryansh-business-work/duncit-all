jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@modules/platform/aisensy/aisensy.gateway', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.gateway'),
  isAisensyConfigured: jest.fn(async () => true),
}));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.project'),
  isProjectApiConfigured: jest.fn(async () => true),
  listCampaigns: jest.fn(async () => []),
  listTemplates: jest.fn(async () => []),
}));

import { GraphQLError } from 'graphql';
import mongoose, { Types } from 'mongoose';
import { LOGS_READER } from '@middleware/rbac';
import { makeContext } from '@test/harness';
import { WaMessageLogModel } from '@modules/platform/whatsapp/waMessageLog.model';
import { CampaignEventModel } from '../../campaigns/campaignEvent.model';
import { LinkCodeModel } from '../../campaigns/whatsapp/whatsapp.links';
import { AudienceListModel } from '../../audienceList.model';
import { WaCampaignModel } from '../../waCampaign.model';
import { WaCampaignRecipientModel } from '../../waCampaignRecipient.model';
import { waCampaignResolvers } from '../../waCampaign.resolver';
import { waCampaignService } from '../../waCampaign.service';
import { WaPricingModel, getWaPricing, ratePerMessage } from '../../waPricing.model';
import { waLogService } from '../../waLog.service';
import { member } from '../../campaigns/__tests__/helpers';

/**
 * The Communications console beside the campaign screens: what it reads of a
 * campaign written there — a draft is none of its business, a pause is a send
 * that is still going, whoever is waiting has not happened yet — and who may
 * read and do what.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);

const campaign = (campaign_id: string, over: Record<string, unknown> = {}) =>
  WaCampaignModel.collection.insertOne({
    campaign_id,
    name: campaign_id,
    wa_campaign_name: 'diwali_offer',
    audience: 'ALL_USERS',
    status: 'SENT',
    template_category: 'MARKETING',
    msg_rate: 1,
    sent_count: 0,
    failed_count: 0,
    skipped_count: 0,
    recipient_count: 0,
    user_ids: [],
    contacts: [],
    buttons: [],
    created_at: ago(1),
    updated_at: ago(1),
    ...over,
  } as never);

describe('the dashboard', () => {
  it('adds up what was sent and what it cost, by category, with the dearest first', async () => {
    await campaign('cheap', { sent_count: 10, failed_count: 1, skipped_count: 2, sent_at: ago(1) });
    await campaign('dear', { sent_count: 100, status: 'PAUSED' });
    await campaign('utility', { template_category: 'UTILITY', msg_rate: 0.1, sent_count: 10 });
    await campaign('bare', { template_category: null, msg_rate: null, sent_count: null });
    await campaign('draft', { status: 'DRAFT' });
    await campaign('old', { sent_count: 1_000, created_at: ago(40) });
    const board = await waCampaignService.dashboard({ from: ago(7).toISOString(), to: new Date().toISOString() });
    expect(board).toMatchObject({ currency_symbol: '₹', campaigns: 4, messages_sent: 120, messages_failed: 1, messages_skipped: 2, total_cost: 111 });
    expect(board.by_category.map(({ category, campaigns }) => [category, campaigns])).toEqual([['MARKETING', 2], ['UTILITY', 1], ['', 1]]);
    expect(board.top_campaigns.map(({ campaign_id, status, cost }) => [campaign_id, status, cost])).toEqual([
      ['dear', 'SENDING', 100],
      ['cheap', 'SENT', 10],
      ['utility', 'SENT', 1],
      ['bare', 'SENT', 0],
    ]);
    expect(board.top_campaigns[1].sent_at).not.toBeNull();
  });

  it('uses what AiSensy billed for a campaign once that is known, wherever its cost is read', async () => {
    await campaign('billed', { sent_count: 20, billed_cost: 26.58 });
    await campaign('free', { sent_count: 5, billed_cost: 0, created_at: ago(2) });
    await campaign('estimated', { sent_count: 3, billed_cost: null, created_at: ago(3) });
    expect((await waCampaignService.dashboard({})).total_cost).toBeCloseTo(29.58, 5);
    expect((await waLogService.table()).rows.map((row) => [(row as { name: string }).name, (row as { cost: number }).cost])).toEqual([['billed', 26.58], ['free', 0], ['estimated', 3]]);
    await campaign('older', { msg_rate: null, sent_count: null });
    expect(await Promise.all(['billed', 'free', 'estimated', 'older'].map(async (id) => (await waCampaignService.byId(id)).cost))).toEqual([26.58, 0, 3, 0]);
  });

  it('reads everything when no window, or no real one, is given', async () => {
    await campaign('old', { sent_count: 5, created_at: ago(400) });
    await campaign('draft', { status: 'DRAFT', sent_count: 5 });
    expect(await waCampaignService.dashboard({})).toMatchObject({ campaigns: 1, messages_sent: 5 });
    expect(await waCampaignService.dashboard({ from: 'x', to: 'y' })).toMatchObject({ campaigns: 1 });
    await WaPricingModel.updateOne({ singleton_key: 'whatsapp' }, { $set: { currency_symbol: null } });
    expect((await waCampaignService.dashboard({})).currency_symbol).toBe('₹');
  });
});

describe('the log', () => {
  const message = (over: Record<string, unknown> = {}) =>
    WaMessageLogModel.collection.insertOne({ event_key: 'WELCOME', campaign: 'welcome', destination: '919876500001', status: 'SENT', template_category: 'UTILITY', msg_rate: 0.1, reason: '', created_at: ago(2), ...over } as never);

  it('holds campaigns and automatic messages together, newest first, without the drafts', async () => {
    await campaign('sent', { sent_count: 2, recipient_count: 3, skipped_count: 1 });
    await campaign('paused', { status: 'PAUSED', created_at: ago(3) });
    await campaign('draft', { status: 'DRAFT' });
    await message();
    await message({ status: 'FAILED', created_at: ago(4) });
    await message({ status: 'SKIPPED', created_at: ago(5), msg_rate: null });
    const all = await waLogService.table();
    expect(all.rows.map((row) => [(row as { kind: string }).kind, (row as { status: string }).status])).toEqual([
      ['CAMPAIGN', 'SENT'],
      ['AUTOMATIC', 'SENT'],
      ['CAMPAIGN', 'SENDING'],
      ['AUTOMATIC', 'FAILED'],
      ['AUTOMATIC', 'SKIPPED'],
    ]);
    expect(all.rows[0]).toMatchObject({ name: 'sent', cost: 2, recipient_count: 3, created_at: expect.any(String) });
    const only = async (value: string) => (await waLogService.table({ filters: [{ field: 'kind', op: 'eq', value }] })).total;
    expect([await only('CAMPAIGN'), await only('AUTOMATIC')]).toEqual([2, 3]);
    expect((await waLogService.table({ filters: [{ field: 'kind', op: 'in', values: ['CAMPAIGN', 'AUTOMATIC'] }] })).total).toBe(5);
    expect((await waLogService.table({ filters: [{ field: 'kind', op: 'eq' }] })).total).toBe(5);
    expect((await waLogService.table({ sort_by: 'name', sort_dir: 'asc', page: 2, page_size: 2 })).rows).toHaveLength(2);
    expect((await waLogService.table({ sort_by: 'nonsense', page: 0, page_size: 1_000 })).page_size).toBe(100);
  });

  it('counts what each AiSensy campaign produced, on both records', async () => {
    await campaign('one', { sent_count: 2, recipient_count: 4 });
    await campaign('nameless', { wa_campaign_name: ' ', sent_count: 9 });
    await WaCampaignModel.collection.insertOne({ campaign_id: 'bare', status: 'SENT' } as never);
    await message({ campaign: 'diwali_offer' });
    await message({ status: 'FAILED' });
    const counts = await waLogService.counts();
    expect(counts.sort((a, b) => a.campaign.localeCompare(b.campaign))).toEqual([
      { campaign: 'diwali_offer', sent: 3, attempts: 5 },
      { campaign: 'welcome', sent: 0, attempts: 1 },
    ]);
  });

  it('is empty, not an error, with nothing in it', async () => {
    expect(await waLogService.table({})).toEqual({ rows: [], total: 0, page: 1, page_size: 25 });
    expect(await waLogService.counts()).toEqual([]);
  });
});

describe('a campaign written on the campaign screens', () => {
  it('is not here while it is a draft', async () => {
    await campaign('draft', { status: 'DRAFT' });
    await campaign('paused', { status: 'PAUSED' });
    expect((await waCampaignService.table()).rows.map((row) => [row.campaign_id, row.status])).toEqual([['paused', 'SENDING']]);
    await expect(waCampaignService.byId('draft')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(waCampaignService.retry('draft')).rejects.toThrow('That campaign has not run yet');
    await expect(waCampaignService.retry('paused')).rejects.toThrow('That campaign is sending right now');
  });

  it('shows a button of its own by the page it opens, and only the people something happened to', async () => {
    await campaign('sent', { buttons: [{ index: 0, value: '', url: 'https://duncit.com/book' }, { index: 1 }], contacts: [{}], media: { url: 'https://cdn.test/a.jpg' } });
    expect(await waCampaignService.byId('sent')).toMatchObject({
      buttons: [{ index: 0, value: 'https://duncit.com/book' }, { index: 1, value: '' }],
      contacts: [{ name: '', extension: '', number: '' }],
      media: { url: 'https://cdn.test/a.jpg', filename: '' },
    });
    for (const status of ['SENT', 'SKIPPED', 'FAILED', 'PENDING', 'SENDING']) await WaCampaignRecipientModel.create({ campaign_id: 'sent', slot: status, name: status, status });
    const { rows, total } = await waCampaignService.recipients('sent', { sort_by: 'name', sort_dir: 'asc' });
    expect([total, rows.map((row) => row.name)]).toEqual([3, ['FAILED', 'SENT', 'SKIPPED']]);
    expect((await waCampaignService.recipientsCsv('sent')).split('\n')).toHaveLength(4);
  });

  it('reads a row stored with nothing but its name', async () => {
    await WaCampaignModel.collection.insertOne({ campaign_id: 'bare', name: 'Bare', status: 'SENT', created_at: ago(1) } as never);
    await WaCampaignRecipientModel.collection.insertOne({ campaign_id: 'bare', status: 'SENT', lead_id: new Types.ObjectId(), destination: null, created_at: ago(1) } as never);
    expect(await waCampaignService.byId('bare')).toMatchObject({ template_name: '', cost: 0, media: null, buttons: [], user_ids: [], contacts: [], repeat_every_days: 0, series_id: '', error: null });
    const [row] = (await waCampaignService.recipients('bare', null, false)).rows;
    expect(row).toMatchObject({ name: '', destination: '', reason: '', submitted_message_id: '', template_params: [], attempts: 1, updated_at: null });
    expect((await waCampaignService.recipients('bare', null, true)).rows).toEqual([row]);
    expect(await waCampaignService.recipientsCsv('bare', false)).toContain('"","","SENT","","","","1"');
    expect(await waCampaignService.wentToLeads('bare')).toBe(true);
    expect(await waCampaignService.wentToLeads('nothing')).toBe(false);
  });

  it('is for leads when the list it was sent to holds them', async () => {
    const leads = new Types.ObjectId();
    const members = new Types.ObjectId();
    await AudienceListModel.collection.insertMany([
      { _id: leads, name: 'Venues', kind: 'CRM' },
      { _id: members, name: 'Members', kind: 'IN_APP' },
    ] as never);
    await campaign('to-leads', { audience: 'AUDIENCE_LIST', audience_list_id: leads });
    await campaign('to-members', { audience: 'AUDIENCE_LIST', audience_list_id: members });
    expect(await waCampaignService.wentToLeads('to-leads')).toBe(true);
    expect(await waCampaignService.wentToLeads('to-members')).toBe(false);
  });

  it('goes with everything kept about its people when it is deleted', async () => {
    await campaign('gone');
    await WaCampaignRecipientModel.create({ campaign_id: 'gone', slot: '1', status: 'SENT' });
    await LinkCodeModel.create({ code: 'abc', campaign_id: 'gone', recipient_id: new Types.ObjectId(), link_index: 0, url: 'https://duncit.com' });
    await CampaignEventModel.create({ channel: 'WHATSAPP', campaign_id: 'gone', kind: 'CLICKED', source: 'LINK', at: new Date() });
    await waCampaignService.remove('gone');
    expect(await Promise.all([WaCampaignRecipientModel, LinkCodeModel, CampaignEventModel].map((model) => model.countDocuments({})))).toEqual([0, 0, 0]);
  });
});

describe('who may', () => {
  const ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'COMMUNICATIONS_MANAGER', 'MARKETING_MANAGER', 'MARKETING_EDITOR', LOGS_READER, 'USER'];
  const { Query, Mutation } = waCampaignResolvers;
  const through = async (call: (ctx: ReturnType<typeof makeContext>) => unknown) => {
    const allowed: string[] = [];
    for (const role of ROLES) {
      try {
        await call(makeContext({ roles: [role] }));
        allowed.push(role);
      } catch (error) {
        if (!(error instanceof GraphQLError) || error.extensions.code !== 'FORBIDDEN') allowed.push(role);
      }
    }
    return allowed;
  };
  const CONSOLE = ['SUPER_ADMIN', 'CITY_ADMIN', 'COMMUNICATIONS_MANAGER'];
  const CAMPAIGNS = [...CONSOLE, 'MARKETING_MANAGER'];
  const LOG = [...CONSOLE, LOGS_READER];

  it.each<[string, (ctx: ReturnType<typeof makeContext>) => unknown, string[]]>([
    // What a campaign is written with: the Marketing console too.
    ['waCampaignConfigured', (ctx) => Query.waCampaignConfigured(null, null, ctx), CAMPAIGNS],
    ['waCampaignVariables', (ctx) => Query.waCampaignVariables(null, null, ctx), CAMPAIGNS],
    ['aisensyProjectConfigured', (ctx) => Query.aisensyProjectConfigured(null, null, ctx), [...CAMPAIGNS, LOGS_READER]],
    ['aisensyCampaigns', (ctx) => Query.aisensyCampaigns(null, null, ctx), [...CAMPAIGNS, LOGS_READER]],
    ['aisensyTemplates', (ctx) => Query.aisensyTemplates(null, null, ctx), [...CAMPAIGNS, LOGS_READER]],
    // The console's own.
    ['sendWaTestMessage', (ctx) => Mutation.sendWaTestMessage(null, { input: {} }, ctx), CONSOLE],
    ['waCampaignNames', (ctx) => Query.waCampaignNames(null, null, ctx), CONSOLE],
    ['waCampaignReach', (ctx) => Query.waCampaignReach(null, { audience: 'ALL_USERS' }, ctx), CONSOLE],
    ['waCampaignUserSearch', (ctx) => Query.waCampaignUserSearch(null, { search: 'a' }, ctx), CONSOLE],
    ['waCampaignDashboard', (ctx) => Query.waCampaignDashboard(null, {}, ctx), CONSOLE],
    ['waCampaignsTable', (ctx) => Query.waCampaignsTable(null, {}, ctx), CONSOLE],
    ['waSendCounts', (ctx) => Query.waSendCounts(null, null, ctx), CONSOLE],
    ['createWaCampaignName', (ctx) => Mutation.createWaCampaignName(null, { input: {} }, ctx), CONSOLE],
    ['deleteWaCampaignName', (ctx) => Mutation.deleteWaCampaignName(null, { id: String(new Types.ObjectId()) }, ctx), CONSOLE],
    ['sendWaCampaign', (ctx) => Mutation.sendWaCampaign(null, { input: {} }, ctx), CONSOLE],
    ['cancelWaCampaign', (ctx) => Mutation.cancelWaCampaign(null, { campaign_id: 'x' }, ctx), CONSOLE],
    ['retryWaCampaign', (ctx) => Mutation.retryWaCampaign(null, { campaign_id: 'x' }, ctx), CONSOLE],
    ['deleteWaCampaign', (ctx) => Mutation.deleteWaCampaign(null, { campaign_id: 'x' }, ctx), CONSOLE],
    ['updateWaPricing', (ctx) => Mutation.updateWaPricing(null, { input: {} }, ctx), CONSOLE],
    // And what the Logs console reads of it.
    ['waPricing', (ctx) => Query.waPricing(null, null, ctx), LOG],
    ['waLogs', (ctx) => Query.waLogs(null, {}, ctx), LOG],
    ['waCampaign', (ctx) => Query.waCampaign(null, { campaign_id: 'x' }, ctx), LOG],
    ['waCampaignRecipients', (ctx) => Query.waCampaignRecipients(null, { campaign_id: 'x' }, ctx), LOG],
    ['waCampaignRecipientsCsv', (ctx) => Query.waCampaignRecipientsCsv(null, { campaign_id: 'x' }, ctx), LOG],
  ])('%s', async (_name, call, roles) => {
    expect((await through(call)).sort()).toEqual([...roles].sort());
  });
});

describe('a test send', () => {
  it('is filed under the person who sent it, by their name as the console shows it', async () => {
    const asha = await member({ first_name: 'Asha', last_name: 'Rao' });
    const testSend = jest.spyOn(waCampaignService, 'testSend').mockResolvedValue({ ok: true } as never);
    const input = { wa_campaign_name: 'welcome_back', destination: '919876543210' };
    await waCampaignResolvers.Mutation.sendWaTestMessage(null, { input }, makeContext({ id: String(asha._id), roles: ['COMMUNICATIONS_MANAGER'] }));
    expect(testSend).toHaveBeenCalledWith(input, { id: String(asha._id), name: 'Asha Rao' });
    testSend.mockRestore();
  });
});

describe('what a message costs', () => {
  it('is its kind’s rate and the fee on top, nothing for a free kind, and nothing for one nobody knows', async () => {
    const pricing = await getWaPricing();
    pricing.marketing_per_msg = 1;
    pricing.platform_fee_per_msg = 0.05;
    expect(['MARKETING', ' marketing ', 'UTILITY', 'SERVICE', 'NEWSLETTER', null].map((category) => ratePerMessage(pricing, category))).toEqual([1.05, 1.05, 0.195, 0, 0, 0]);
    await WaPricingModel.collection.updateOne({ singleton_key: 'whatsapp' }, { $set: { marketing_per_msg: null } });
    expect(ratePerMessage(await getWaPricing(), 'MARKETING')).toBe(0);
  });
});
