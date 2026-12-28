jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@modules/platform/aisensy/aisensy.gateway', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.gateway'),
  isAisensyConfigured: jest.fn(async () => true),
}));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.project'),
  isProjectApiConfigured: jest.fn(async () => true),
  listCampaigns: jest.fn(),
  listTemplates: jest.fn(),
}));
jest.mock('@modules/platform/aisensy/aisensy.insights', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.insights'),
  aisensyWallet: jest.fn(),
  campaignUsage: jest.fn(),
  campaignOutcome: jest.fn(async () => []),
  campaignBill: jest.fn(async () => ({ messages: 0, credit: 0, countries: [], conversations: [] })),
}));

import { GraphQLError } from 'graphql';
import mongoose, { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { makeContext } from '@test/harness';
import { aisensyWallet, campaignUsage } from '@modules/platform/aisensy/aisensy.insights';
import { listCampaigns, listTemplates } from '@modules/platform/aisensy/aisensy.project';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import { UserModel } from '@modules/access/user/user.model';
import { audienceListService } from '../../../audienceList.service';
import { contact, define, venue } from '../../../crmAudience/__tests__/fixtures';
import { EmailCampaignRecipientModel } from '../../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../../marketing.model';
import { WaCampaignModel } from '../../../waCampaign.model';
import { campaignResolvers, launchTime } from '../../campaign.resolver';
import { CAMPAIGN_ROLES, CAMPAIGN_SETTINGS_ROLES, SOCIAL_CAMPAIGN_ROLES, WHATSAPP_CAMPAIGN_ROLES, rolesFor, visibleChannels } from '../../campaign.access';
import { forgetCampaignSettings } from '../../campaignSettings.service';
import { CAMPAIGN_CHANNELS, isSocialChannel } from '../../campaign.types';
import { campaignWhatsappResolvers } from '../../whatsapp/whatsapp.campaign.resolver';
import { forgetWalletChecks } from '../../whatsapp/whatsapp.engine';
import { forgetWallet } from '../../whatsapp/whatsapp.wallet';
import { MJML, mailServer, member, memberList, runEmail, runWhatsapp, subscriber } from '../helpers';
import { BASE, aisensyCampaign, aisensyTemplate, wallet, whatsappInput } from '../whatsappHelpers';

/** Who may do what with a campaign, call by call, and what each call answers. */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

let mail: ReturnType<typeof mailServer>;
beforeEach(() => {
  forgetCampaignSettings();
  forgetWallet();
  forgetWalletChecks();
  mail = mailServer();
  jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign()]);
  jest.mocked(listTemplates).mockResolvedValue([aisensyTemplate()]);
  jest.mocked(aisensyWallet).mockResolvedValue(wallet());
  jest.mocked(campaignUsage).mockResolvedValue([{ category: 'MARKETING', messages: 10, credit: 8 }]);
  jest.spyOn(aisensyService, 'send').mockResolvedValue({ ok: true, submitted_message_id: 'm', message: 'ok' });
});
afterEach(() => jest.restoreAllMocks());

const ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'COMMUNICATIONS_MANAGER', 'MARKETING_EDITOR', 'CRM_MANAGER', 'CRM_EXECUTIVE', 'ZONAL_ADMIN', 'SUPPORT_USER', 'FINANCE_MANAGER', 'USER'];
const as = (...roles: string[]) => makeContext({ roles });
type Call = (ctx: GraphQLContext) => unknown;

/** Run a call the way GraphQL would: a resolver may refuse at once or in its promise. */
async function codeOf(call: Call, ctx: GraphQLContext): Promise<string> {
  try {
    await call(ctx);
    return 'ALLOWED';
  } catch (error) {
    if (!(error instanceof GraphQLError)) return `threw ${String(error)}`;
    const code = String(error.extensions.code);
    return code === 'FORBIDDEN' || code === 'UNAUTHENTICATED' ? code : 'ALLOWED';
  }
}

/** Every role that is let through to the call itself, whatever it then answers. */
async function letThrough(call: Call): Promise<string[]> {
  expect(await codeOf(call, makeContext())).not.toBe('ALLOWED');
  const through: string[] = [];
  for (const role of ROLES) if ((await codeOf(call, as(role))) === 'ALLOWED') through.push(role);
  return through.sort();
}

const { Query, Mutation } = campaignResolvers;
const Wa = campaignWhatsappResolvers;
const sorted = (roles: readonly string[]) => [...roles].sort();
const ref = (channel: 'EMAIL' | 'WHATSAPP' | 'NOTIFICATION' | 'INSTAGRAM', id = 'nothing') => ({ channel, id });
const DRAFT = { when: 'DRAFT' as const };
const NOW = { when: 'NOW' as const };
const emailInput = (over = {}) => ({ name: 'October drop', audience: { kind: 'SUBSCRIBERS' as const }, subject: 'News', body: MJML, schedule: DRAFT, ...over });

describe('each call is for the seats that run that channel', () => {
  const EVERY = sorted([...new Set([...WHATSAPP_CAMPAIGN_ROLES, ...SOCIAL_CAMPAIGN_ROLES])]);
  it.each<[string, Call, readonly string[]]>([
    ['campaignAudienceCheck by email', (ctx) => Query.campaignAudienceCheck(null, { channel: 'EMAIL', audience: { kind: 'SUBSCRIBERS' } }, ctx), CAMPAIGN_ROLES],
    ['campaignAudienceCheck on WhatsApp', (ctx) => Query.campaignAudienceCheck(null, { channel: 'WHATSAPP', audience: { kind: 'ALL_USERS' } }, ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['campaignAudienceCheck in the app', (ctx) => Query.campaignAudienceCheck(null, { channel: 'NOTIFICATION', audience: { kind: 'ALL_USERS' } }, ctx), CAMPAIGN_ROLES],
    ['campaignsTable', (ctx) => Query.campaignsTable(null, {}, ctx), EVERY],
    ['campaignsTable of email alone', (ctx) => Query.campaignsTable(null, { channels: ['EMAIL'] }, ctx), CAMPAIGN_ROLES],
    ['campaignDetail of an email', (ctx) => Query.campaignDetail(null, ref('EMAIL'), ctx), CAMPAIGN_ROLES],
    ['campaignDetail on WhatsApp', (ctx) => Query.campaignDetail(null, ref('WHATSAPP'), ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['campaignRecipientsTable', (ctx) => Query.campaignRecipientsTable(null, ref('EMAIL'), ctx), CAMPAIGN_ROLES],
    ['campaignRecipient', (ctx) => Query.campaignRecipient(null, { ...ref('EMAIL'), recipient_id: 'x' }, ctx), CAMPAIGN_ROLES],
    ['campaignRecipientsCsv', (ctx) => Query.campaignRecipientsCsv(null, ref('WHATSAPP'), ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['campaignDashboard', (ctx) => Query.campaignDashboard(null, { from: '2026-11-01', to: '2026-11-02' }, ctx), EVERY],
    ['campaignSettings', (ctx) => Query.campaignSettings(null, null, ctx), EVERY],
    ['previewEmailCampaign', (ctx) => Query.previewEmailCampaign(null, { input: emailInput() }, ctx), CAMPAIGN_ROLES],
    ['emailCampaignVariables', (ctx) => Query.emailCampaignVariables(null, null, ctx), CAMPAIGN_ROLES],
    ['userCampaigns', (ctx) => Query.userCampaigns(null, { user_id: 'x' }, ctx), ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER', 'MARKETING_MANAGER']],
    ['userCampaignSummary', (ctx) => Query.userCampaignSummary(null, { user_id: 'x' }, ctx), ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER', 'MARKETING_MANAGER']],
    ['saveEmailCampaign', (ctx) => Mutation.saveEmailCampaign(null, { input: emailInput() }, ctx), CAMPAIGN_ROLES],
    ['sendEmailCampaignTest', (ctx) => Mutation.sendEmailCampaignTest(null, { input: emailInput(), to: ['t@x.com'] }, ctx), CAMPAIGN_ROLES],
    ['launchCampaign by email', (ctx) => Mutation.launchCampaign(null, { ...ref('EMAIL'), schedule: NOW }, ctx), CAMPAIGN_ROLES],
    ['launchCampaign on WhatsApp', (ctx) => Mutation.launchCampaign(null, { ...ref('WHATSAPP'), schedule: NOW }, ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['pauseCampaign', (ctx) => Mutation.pauseCampaign(null, ref('EMAIL'), ctx), CAMPAIGN_ROLES],
    ['resumeCampaign', (ctx) => Mutation.resumeCampaign(null, ref('WHATSAPP'), ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['cancelCampaign', (ctx) => Mutation.cancelCampaign(null, ref('EMAIL'), ctx), CAMPAIGN_ROLES],
    ['endCampaign', (ctx) => Mutation.endCampaign(null, ref('EMAIL'), ctx), CAMPAIGN_ROLES],
    ['retryCampaign', (ctx) => Mutation.retryCampaign(null, ref('EMAIL'), ctx), CAMPAIGN_ROLES],
    ['deleteCampaign', (ctx) => Mutation.deleteCampaign(null, ref('WHATSAPP'), ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['createAudienceFromCampaign', (ctx) => Mutation.createAudienceFromCampaign(null, { ...ref('EMAIL'), which: 'SENT', name: 'Them' }, ctx), CAMPAIGN_ROLES],
    ['updateCampaignSettings', (ctx) => Mutation.updateCampaignSettings(null, { input: {} }, ctx), CAMPAIGN_SETTINGS_ROLES],
    ['whatsappWallet', (ctx) => Wa.Query.whatsappWallet(null, {}, ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['whatsappEstimate', (ctx) => Wa.Query.whatsappEstimate(null, { wa_campaign_name: 'diwali_offer', messages: 1 }, ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['whatsappRates', (ctx) => Wa.Query.whatsappRates(null, null, ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['whatsappObservedRates', (ctx) => Wa.Query.whatsappObservedRates(null, {}, ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['whatsappTrackedBase', (ctx) => Wa.Query.whatsappTrackedBase(null, null, ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['saveWhatsappCampaign', (ctx) => Wa.Mutation.saveWhatsappCampaign(null, { input: { ...whatsappInput(), schedule: DRAFT } }, ctx), WHATSAPP_CAMPAIGN_ROLES],
    ['updateWhatsappRates', (ctx) => Wa.Mutation.updateWhatsappRates(null, { input: {} }, ctx), [...CAMPAIGN_SETTINGS_ROLES, 'COMMUNICATIONS_MANAGER']],
    ['applyObservedWhatsappRates', (ctx) => Wa.Mutation.applyObservedWhatsappRates(null, {}, ctx), [...CAMPAIGN_SETTINGS_ROLES, 'COMMUNICATIONS_MANAGER']],
    ['syncWhatsappCampaign', (ctx) => Wa.Mutation.syncWhatsappCampaign(null, { id: 'nothing' }, ctx), WHATSAPP_CAMPAIGN_ROLES],
  ])('%s', async (_name, call, roles) => {
    expect(await letThrough(call)).toEqual(sorted(roles));
  });

  it.each(['leadCampaigns', 'leadCampaignSummary'] as const)('%s is the CRM’s', async (name) => {
    const through = await letThrough((ctx) => Query[name](null, { lead_type: 'VENUE_LEAD', lead_id: 'x' }, ctx));
    expect(through).toEqual(expect.arrayContaining(['SUPER_ADMIN', 'CRM_MANAGER']));
    for (const role of ['USER', 'FINANCE_MANAGER', 'COMMUNICATIONS_MANAGER', 'CITY_ADMIN']) expect(through).not.toContain(role);
  });

  it('a seat sees its own channels, and is refused when it asks for none of them', () => {
    expect(visibleChannels(as('SUPER_ADMIN'))).toEqual([...CAMPAIGN_CHANNELS]);
    expect(visibleChannels(as('COMMUNICATIONS_MANAGER'))).toEqual(['WHATSAPP']);
    expect(visibleChannels(as('MARKETING_EDITOR'))).toEqual(CAMPAIGN_CHANNELS.filter(isSocialChannel));
    expect(visibleChannels(as('COMMUNICATIONS_MANAGER'), ['EMAIL', 'WHATSAPP'])).toEqual(['WHATSAPP']);
    expect(() => visibleChannels(as('COMMUNICATIONS_MANAGER'), ['EMAIL'])).toThrow(/access denied/i);
    expect([rolesFor('EMAIL'), rolesFor('POPUP'), rolesFor('WHATSAPP'), rolesFor('X')]).toEqual([CAMPAIGN_ROLES, CAMPAIGN_ROLES, WHATSAPP_CAMPAIGN_ROLES, SOCIAL_CAMPAIGN_ROLES]);
  });
});

describe('CRM leads', () => {
  const crmList = () => audienceListService.createCrm({ name: 'Venues', owner: 'Asha', definition: define(['VENUE_LEAD']) });
  const toList = (list_id: string, over = {}) => ({ kind: 'LIST' as const, list_id, ...over });

  it('are written to by email only by the seats that work with leads, whichever way the list is named', async () => {
    await venue('One', { contacts: [contact({ email: 'one@x.com' })] });
    const crm = await crmList();
    const members = await memberList();
    for (const audience of [toList(crm.id), { kind: 'ALL_USERS' as const, exclude_list_ids: [crm.id] }]) {
      expect(await letThrough((ctx) => Query.campaignAudienceCheck(null, { channel: 'EMAIL', audience }, ctx))).toEqual(['MARKETING_MANAGER', 'SUPER_ADMIN']);
      expect(await letThrough((ctx) => Mutation.saveEmailCampaign(null, { input: emailInput({ audience }) }, ctx))).toEqual(['MARKETING_MANAGER', 'SUPER_ADMIN']);
    }
    expect(await letThrough((ctx) => Query.campaignAudienceCheck(null, { channel: 'EMAIL', audience: toList(members.id) }, ctx))).toEqual(sorted(CAMPAIGN_ROLES));
    // Already saved by somebody who may: nobody else launches, stops or deletes it.
    const saved = await Mutation.saveEmailCampaign(null, { input: emailInput({ audience: toList(crm.id) }) }, as('SUPER_ADMIN'));
    for (const call of [
      (ctx: GraphQLContext) => Mutation.launchCampaign(null, { ...ref('EMAIL', saved.id), schedule: NOW }, ctx),
      (ctx: GraphQLContext) => Mutation.saveEmailCampaign(null, { input: emailInput({ id: saved.id }) }, ctx),
      (ctx: GraphQLContext) => Mutation.deleteCampaign(null, ref('EMAIL', saved.id), ctx),
    ]) expect(await codeOf(call, as('CITY_ADMIN'))).toBe('FORBIDDEN');
  });

  it('on WhatsApp by Communications too', async () => {
    const crm = await crmList();
    expect(await letThrough((ctx) => Query.campaignAudienceCheck(null, { channel: 'WHATSAPP', audience: toList(crm.id) }, ctx))).toEqual(['COMMUNICATIONS_MANAGER', 'MARKETING_MANAGER', 'SUPER_ADMIN']);
    expect(await letThrough((ctx) => Wa.Mutation.saveWhatsappCampaign(null, { input: { ...whatsappInput({ audience: toList(crm.id) }), schedule: DRAFT } }, ctx))).toEqual(['COMMUNICATIONS_MANAGER', 'MARKETING_MANAGER', 'SUPER_ADMIN']);
  });

  it('are listed as recipients only to those seats, even once the list is gone, and in full only to the CRM’s', async () => {
    await venue('One', { contacts: [contact({ email: 'one@x.com' })] });
    const crm = await crmList();
    const saved = await Mutation.saveEmailCampaign(null, { input: emailInput({ audience: toList(crm.id), schedule: NOW }) }, as('SUPER_ADMIN'));
    await runEmail(saved.id);
    await audienceListService.remove(crm.id);
    const recipients = (ctx: GraphQLContext) => Query.campaignRecipientsTable(null, { ...ref('EMAIL', saved.id), which: 'SENT' }, ctx);
    expect(await letThrough(recipients)).toEqual(['MARKETING_MANAGER', 'SUPER_ADMIN']);
    expect((await recipients(as('SUPER_ADMIN'))).rows.map((row) => row.address)).toEqual(['one@x.com']);
    const [masked] = (await recipients(as('MARKETING_MANAGER'))).rows;
    expect(masked.address).not.toBe('one@x.com');
    expect(await Query.campaignRecipientsCsv(null, ref('EMAIL', saved.id), as('MARKETING_MANAGER'))).not.toContain('one@x.com');
    const one = await Query.campaignRecipient(null, { ...ref('EMAIL', saved.id), recipient_id: masked.id }, as('MARKETING_MANAGER'));
    expect(one.recipient.address).toBe(masked.address);
    const list = await Mutation.createAudienceFromCampaign(null, { ...ref('EMAIL', saved.id), which: 'SENT', name: 'Venues we wrote to' }, as('MARKETING_MANAGER'));
    expect(list).toMatchObject({ kind: 'CRM', mode: 'FIXED', lead_types: ['VENUE_LEAD'] });
  });
});

describe('a campaign, from draft to done', () => {
  const me = as('MARKETING_MANAGER');

  it('by email', async () => {
    await subscriber('a@x.com');
    await subscriber('b@x.com');
    const draft = await Mutation.saveEmailCampaign(null, { input: emailInput() }, me);
    expect(draft).toMatchObject({ channel: 'EMAIL', state: 'DRAFT', actions: ['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE'] });
    const later = await Mutation.saveEmailCampaign(null, { input: emailInput({ id: draft.id, schedule: { when: 'LATER', at: new Date(Date.now() + 3_600_000).toISOString() } }) }, me);
    expect(later).toMatchObject({ id: draft.id, state: 'SCHEDULED', scheduled_at: expect.any(String) });
    const refused = { message: 'That cannot be done with this campaign as it stands', extensions: { code: 'BAD_USER_INPUT' } };
    await expect(Mutation.pauseCampaign(null, ref('EMAIL', draft.id), me)).rejects.toMatchObject(refused);
    expect(await Mutation.launchCampaign(null, { ...ref('EMAIL', draft.id), schedule: NOW }, me)).toMatchObject({ state: 'SENDING' });
    expect(await Mutation.pauseCampaign(null, ref('EMAIL', draft.id), me)).toMatchObject({ state: 'PAUSED' });
    expect(await Mutation.resumeCampaign(null, ref('EMAIL', draft.id), me)).toMatchObject({ state: 'SENDING' });
    mail.smtp.mockRejectedValueOnce(new Error('Busy'));
    await runEmail(draft.id);
    expect(await Query.campaignDetail(null, ref('EMAIL', draft.id), me)).toMatchObject({ campaign: { state: 'SENT', stats: { sent: 1, failed: 1 } }, email: { subject: 'News' } });
    expect(await Mutation.retryCampaign(null, ref('EMAIL', draft.id), me)).toMatchObject({ state: 'SENDING' });
    expect(await runEmail(draft.id)).toMatchObject({ status: 'SENT', sent_count: 2 });
    await expect(Mutation.endCampaign(null, ref('EMAIL', draft.id), me)).rejects.toMatchObject(refused);
    await expect(Mutation.deleteCampaign(null, ref('EMAIL', draft.id), me)).rejects.toMatchObject({ message: expect.stringContaining('is kept') });
    expect((await Query.campaignsTable(null, { channels: ['EMAIL'] }, me)).total).toBe(1);
    expect((await Query.campaignDashboard(null, { from: new Date(Date.now() - 86_400_000).toISOString(), to: new Date(Date.now() + 1_000).toISOString() }, me)).totals.sent).toBe(2);
  });

  it('cancelled, and deleted when it reached nobody', async () => {
    await subscriber('a@x.com');
    const saved = await Mutation.saveEmailCampaign(null, { input: emailInput({ schedule: NOW }) }, me);
    expect(await Mutation.cancelCampaign(null, ref('EMAIL', saved.id), me)).toMatchObject({ state: 'CANCELLED' });
    expect(await Mutation.deleteCampaign(null, ref('EMAIL', saved.id), me)).toBe(true);
    expect(await MarketingCampaignModel.countDocuments()).toBe(0);
  });

  it('on WhatsApp, with its wallet, estimate, rates and figures', async () => {
    await member({ first_name: 'Ana', email: 'ana@x.com', phone: '9876500001' });
    expect(await Wa.Query.whatsappTrackedBase(null, null, me)).toBe(BASE);
    expect(await Wa.Query.whatsappWallet(null, { fresh: true }, me)).toMatchObject({ balance: 1_000, configured: true });
    expect(await Wa.Query.whatsappEstimate(null, { wa_campaign_name: 'diwali_offer', messages: 10 }, me)).toMatchObject({ total: 10.9, enough: true });
    expect(await Wa.Query.whatsappObservedRates(null, { days: 7 }, me)).toEqual([{ category: 'MARKETING', messages: 10, spent: 8, per_message: 0.8 }]);
    expect(await Wa.Mutation.applyObservedWhatsappRates(null, { days: 7 }, me)).toMatchObject({ marketing_per_msg: 0.8, source: 'AISENSY' });
    expect(await Wa.Mutation.updateWhatsappRates(null, { input: { marketing_per_msg: 1 } }, me)).toMatchObject({ marketing_per_msg: 1, source: 'MANUAL' });
    expect(await Wa.Query.whatsappRates(null, null, me)).toMatchObject({ marketing_per_msg: 1 });
    const draft = await Wa.Mutation.saveWhatsappCampaign(null, { input: { ...whatsappInput(), schedule: DRAFT } }, me);
    const started = await Wa.Mutation.saveWhatsappCampaign(null, { input: { ...whatsappInput({ id: draft.id, name: 'Renamed' }), schedule: NOW } }, me);
    expect(started).toMatchObject({ id: draft.id, name: 'Renamed', state: 'SENDING' });
    await runWhatsapp(draft.id);
    expect(await Wa.Mutation.syncWhatsappCampaign(null, { id: draft.id }, me)).toMatchObject({ state: 'SENT', stats: { sent: 1, cost: 1 } });
    expect(await WaCampaignModel.findOne({ campaign_id: draft.id }).lean()).toMatchObject({ synced_at: expect.any(Date) });
  });

  it('settings are read and saved', async () => {
    expect(await Query.campaignSettings(null, null, me)).toMatchObject({ email_per_minute: 120 });
    expect(await Mutation.updateCampaignSettings(null, { input: { email_per_minute: 30 } }, me)).toMatchObject({ email_per_minute: 30 });
  });

  it('an email is previewed, and tried out', async () => {
    expect(await Query.previewEmailCampaign(null, { input: emailInput() }, me)).toMatchObject({ subject: 'News', errors: [] });
    expect(await Query.emailCampaignVariables(null, null, me)).toHaveLength(6);
    expect(await Mutation.sendEmailCampaignTest(null, { input: emailInput(), to: ['t@x.com'] }, me)).toBe(1);
  });

  it('an audience made from one belongs to whoever made it, by name when they have one', async () => {
    const asha = await member({ first_name: 'Asha', last_name: 'Rao' });
    const ana = await member({ first_name: 'Ana' });
    await MarketingCampaignModel.create({ campaign_id: 'mail', name: 'Diwali', audience: 'ALL_USERS', subject: 'Hi there', mjml: 'x', status: 'SENT' });
    await EmailCampaignRecipientModel.create({ campaign_id: 'mail', key: 'k', slot: 's', person_type: 'USER', person_id: ana._id, status: 'SENT' });
    const named = await Mutation.createAudienceFromCampaign(null, { ...ref('EMAIL', 'mail'), which: 'SENT', name: 'Got it' }, makeContext({ id: String(asha._id), roles: ['SUPER_ADMIN'] }));
    expect(named).toMatchObject({ kind: 'IN_APP', owner: 'Asha Rao' });
    const byMail = await Mutation.createAudienceFromCampaign(null, { ...ref('EMAIL', 'mail'), which: 'SENT', name: 'Got it too' }, makeContext({ email: 'ops@x.com', roles: ['SUPER_ADMIN'] }));
    expect(byMail.owner).toBe('ops@x.com');
    const id = String(new Types.ObjectId());
    const unnamed = await Mutation.createAudienceFromCampaign(null, { ...ref('EMAIL', 'mail'), which: 'SENT', name: 'Got it three' }, makeContext({ id, roles: ['SUPER_ADMIN'] }));
    expect(unnamed.owner).toBe(id);
  });

  it('a launch is for now, or for a time to come', () => {
    expect([launchTime(NOW), launchTime(DRAFT)]).toEqual([null, null]);
    const at = new Date(Date.now() + 60_000);
    expect(launchTime({ when: 'LATER', at: at.toISOString() })).toEqual(at);
    for (const bad of [{ when: 'LATER' as const }, { when: 'LATER' as const, at: 'soon' }, { when: 'LATER' as const, at: new Date(0).toISOString() }]) {
      expect(() => launchTime(bad)).toThrow(expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT', field: 'schedule' } }));
    }
  });
});

describe('a person’s own campaigns', () => {
  it('are the Admin console’s, held to the city or zones its reader runs', async () => {
    const ana = await member({ first_name: 'Ana', city: 'Pune' });
    await MarketingCampaignModel.create({ campaign_id: 'mail', name: 'Diwali', audience: 'ALL_USERS', subject: 'Hi there', mjml: 'x', status: 'SENT' });
    const row = await EmailCampaignRecipientModel.create({ campaign_id: 'mail', key: 'k', slot: 's', email: 'ana@x.com', person_type: 'USER', person_id: ana._id, status: 'SENT', sent_at: new Date(), opened_at: new Date() });
    const user_id = String(ana._id);
    const admin = as('SUPER_ADMIN');
    const { rows, total } = await Query.userCampaigns(null, { user_id }, admin);
    expect([total, rows[0]]).toMatchObject([1, { channel: 'EMAIL', campaign_id: 'mail', title: 'Diwali', campaign: { id: 'mail' }, recipient: { address: 'ana@x.com', status: 'SENT' } }]);
    expect(await campaignResolvers.PersonCampaign.events(rows[0])).toEqual([]);
    expect(await Query.userCampaignSummary(null, { user_id }, admin)).toMatchObject({ campaigns: 1, sent: 1, opened: 1, by_channel: [{ channel: 'EMAIL', count: 1 }] });
    expect(await Query.userCampaignEvents(null, { user_id, recipient_id: String(row._id) }, admin)).toEqual([]);
    await expect(Query.userCampaignEvents(null, { user_id, recipient_id: String(new Types.ObjectId()) }, admin)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    const of = (city: string) => makeContext({ roles: ['CITY_ADMIN'], assigned_city: city });
    expect(await codeOf((ctx) => Query.userCampaigns(null, { user_id }, ctx), of('Pune'))).toBe('ALLOWED');
    expect(await codeOf((ctx) => Query.userCampaigns(null, { user_id }, ctx), of('Goa'))).toBe('FORBIDDEN');
    expect(await codeOf((ctx) => Query.userCampaignSummary(null, { user_id }, ctx), of('Goa'))).toBe('FORBIDDEN');
    expect(await codeOf((ctx) => Query.userCampaignEvents(null, { user_id, recipient_id: String(row._id) }, ctx), of('Goa'))).toBe('FORBIDDEN');
    await expect(Query.userCampaigns(null, { user_id: 'nope' }, admin)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    // An account with no place of its own is open to every city's reader, as the rest of its page is.
    const bare = new Types.ObjectId();
    await UserModel.collection.insertOne({ _id: bare } as never);
    expect(await Query.userCampaigns(null, { user_id: String(bare) }, admin)).toMatchObject({ rows: [], total: 0 });
    expect(await codeOf((ctx) => Query.userCampaigns(null, { user_id: String(bare) }, ctx), of('Pune'))).toBe('ALLOWED');
  });

  it('are the CRM’s for a lead, with its address hidden from whoever may not read it', async () => {
    const lead = await venue('One', { contacts: [contact({ email: 'one@x.com' })] });
    await MarketingCampaignModel.create({ campaign_id: 'mail', name: 'Diwali', audience: 'AUDIENCE_LIST', audience_list_id: new Types.ObjectId(), subject: 'Hi there', mjml: 'x', status: 'SENT' });
    const row = await EmailCampaignRecipientModel.create({ campaign_id: 'mail', key: 'k', slot: 's', email: 'one@x.com', person_type: 'VENUE_LEAD', person_id: lead._id, lead_type: 'VENUE_LEAD', lead_id: lead._id, status: 'SENT' });
    const args = { lead_type: 'VENUE_LEAD' as const, lead_id: String(lead._id) };
    expect((await Query.leadCampaigns(null, args, as('CRM_MANAGER'))).rows[0].recipient.address).toBe('one@x.com');
    expect(await Query.leadCampaignSummary(null, args, as('CRM_MANAGER'))).toMatchObject({ campaigns: 1 });
    expect(await Query.leadCampaignEvents(null, { ...args, recipient_id: String(row._id) }, as('CRM_MANAGER'))).toEqual([]);
    await expect(Query.leadCampaigns(null, { ...args, lead_id: 'nope' }, as('CRM_MANAGER'))).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});
