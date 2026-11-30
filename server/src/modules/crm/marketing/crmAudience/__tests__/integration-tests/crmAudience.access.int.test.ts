jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { GraphQLError } from 'graphql';
import mongoose, { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { LOGS_READER } from '@middleware/rbac';
import { makeContext } from '@test/harness';
import { EmailCampaignRecipientModel } from '../../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../../marketing.model';
import { marketingResolvers } from '../../../marketing.resolver';
import { marketingService } from '../../../marketing.service';
import { audienceListService } from '../../../audienceList.service';
import { WaCampaignModel } from '../../../waCampaign.model';
import { WaCampaignRecipientModel } from '../../../waCampaignRecipient.model';
import { waCampaignResolvers } from '../../../waCampaign.resolver';
import { waCampaignService } from '../../../waCampaign.service';
import { crmAudienceResolvers } from '../../crmAudience.resolver';
import { contact, define, host, venue, waLead } from '../fixtures';

/**
 * Who may do what with CRM audiences. A lead's contacts are the CRM's: a
 * marketer builds lists of leads without reading them, and a city admin, who
 * has every other marketing door, has no CRM seat and so none of these.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const BUILDERS = ['SUPER_ADMIN', 'MARKETING_MANAGER', 'CRM_MANAGER'];
const EVERYBODY_ELSE = ['CITY_ADMIN', 'ZONAL_ADMIN', 'COMMUNICATIONS_MANAGER', 'MARKETING_EDITOR', 'FINANCE_MANAGER', LOGS_READER, 'USER'];

const as = (...roles: string[]) => makeContext({ roles });
type Call = (ctx: GraphQLContext) => unknown;

/** Run a call the way GraphQL would: a resolver may refuse at once or in its promise. */
const run = async (call: Call, ctx: GraphQLContext) => call(ctx);
const codeOf = async (call: Call, ctx: GraphQLContext): Promise<string> => {
  try {
    await run(call, ctx);
    return 'ALLOWED';
  } catch (error) {
    return error instanceof GraphQLError ? String(error.extensions.code) : `threw ${String(error)}`;
  }
};
const verdicts = async (call: Call, roles: readonly string[]) => Object.fromEntries(await Promise.all(roles.map(async (role) => [role, await codeOf(call, as(role))])));
const all = (roles: readonly string[], verdict: string) => Object.fromEntries(roles.map((role) => [role, verdict]));

const DEFINITION = define(['VENUE_LEAD', 'HOST_LEAD']);
const crmInput = { name: 'Leads', owner: 'Asha', definition: DEFINITION };
const crmList = () => audienceListService.createCrm(crmInput);
const memberList = () => audienceListService.create({ name: 'Members', owner: 'Asha' });

const { Query, Mutation } = marketingResolvers;
const Crm = crmAudienceResolvers;

describe('the CRM audience calls', () => {
  let listId = '';
  beforeEach(async () => {
    await venue('One', { contacts: [contact({ email: 'asha@example.com', mobile_number: '9876543210' })] });
    listId = (await crmList()).id;
  });

  const calls: [string, Call][] = [
    ['crmAudienceFields', (ctx) => Crm.Query.crmAudienceFields(null, {}, ctx)],
    ['crmAudiencePreview', (ctx) => Crm.Query.crmAudiencePreview(null, { definition: DEFINITION }, ctx)],
    ['crmAudiencePreviewTable', (ctx) => Crm.Query.crmAudiencePreviewTable(null, { definition: DEFINITION }, ctx)],
    ['crmAudienceMembersTable', (ctx) => Crm.Query.crmAudienceMembersTable(null, { list_id: listId }, ctx)],
    ['crmAudienceCounts', (ctx) => Crm.Query.crmAudienceCounts(null, { list_id: listId }, ctx)],
    ['createCrmAudienceList', (ctx) => Crm.Mutation.createCrmAudienceList(null, { input: crmInput }, ctx)],
    ['audienceListsTable(kind: CRM)', (ctx) => Query.audienceListsTable(null, { kind: 'CRM' }, ctx)],
    ['audienceList, of leads', (ctx) => Query.audienceList(null, { id: listId }, ctx)],
    ['duplicateAudienceListAsFixed, of leads', (ctx) => Mutation.duplicateAudienceListAsFixed(null, { id: listId, name: 'Copy' }, ctx)],
    ['marketingCampaignRecipientsTable', (ctx) => Query.marketingCampaignRecipientsTable(null, { campaign_id: 'c1' }, ctx)],
  ];

  it.each(calls)('%s is for the seats that work with leads, and nobody else', async (_name, call) => {
    expect(await verdicts(call, BUILDERS)).toEqual(all(BUILDERS, 'ALLOWED'));
    expect(await verdicts(call, EVERYBODY_ELSE)).toEqual(all(EVERYBODY_ELSE, 'FORBIDDEN'));
    expect(await codeOf(call, makeContext())).toBe('UNAUTHENTICATED');
  });

  it('a city admin who is also a marketer is let in as the marketer', async () => {
    expect(await codeOf((ctx) => Crm.Query.crmAudienceCounts(null, { list_id: listId }, ctx), as('CITY_ADMIN', 'MARKETING_MANAGER'))).toBe('ALLOWED');
  });

  it('deleting a list of leads is for the same seats', async () => {
    const remove: Call = (ctx) => Mutation.deleteAudienceList(null, { id: listId }, ctx);
    expect(await verdicts(remove, EVERYBODY_ELSE)).toEqual(all(EVERYBODY_ELSE, 'FORBIDDEN'));
    expect(await audienceListService.kindOf(listId)).toBe('CRM');
    expect(await codeOf(remove, as('CRM_MANAGER'))).toBe('ALLOWED');
    expect(await audienceListService.kindOf(listId)).toBeNull();
  });

  it('saves the list under the person who made it', async () => {
    const id = String(new Types.ObjectId());
    const saved = await Crm.Mutation.createCrmAudienceList(null, { input: crmInput }, makeContext({ id, roles: ['CRM_MANAGER'] }));
    const stored = await mongoose.model('AudienceList').findById(saved.id).lean<{ created_by: Types.ObjectId }>();
    expect(String(stored?.created_by)).toBe(id);
  });
});

describe('the contacts', () => {
  it.each([
    ['SUPER_ADMIN', 'asha@example.com', '9876543210'],
    ['CRM_MANAGER', 'asha@example.com', '9876543210'],
    ['MARKETING_MANAGER', 'a***@example.com', '******3210'],
  ])('%s sees %s and %s, before and after a list is saved', async (role, email, phone) => {
    await host('One', { contacts: [contact({ email: 'asha@example.com', mobile_number: '9876543210' })] });
    const { id } = await crmList();
    for (const page of [
      await Crm.Query.crmAudiencePreviewTable(null, { definition: DEFINITION }, as(role)),
      await Crm.Query.crmAudienceMembersTable(null, { list_id: id }, as(role)),
    ]) {
      expect(page.rows.map((row) => [row.email, row.phone])).toEqual([[email, phone]]);
    }
  });

  it.each([
    ['SUPER_ADMIN', 'asha@example.com'],
    ['CRM_MANAGER', 'asha@example.com'],
    ['MARKETING_MANAGER', 'a***@example.com'],
  ])('%s sees %s among a campaign’s leads, as consoles from before campaigns ask for them', async (role, email) => {
    const asha = { lead_type: 'VENUE_LEAD' as const, lead_id: new Types.ObjectId() };
    const row = (key: string, over: Record<string, unknown> = {}) =>
      EmailCampaignRecipientModel.create({ campaign_id: 'c1', key, slot: key, email: 'asha@example.com', name: 'Asha', person_type: 'VENUE_LEAD', person_id: asha.lead_id, ...asha, status: 'SENT', ...over });
    await row('sent', { opened_at: new Date('2026-11-30T10:00:00Z'), clicked_at: new Date('2026-11-30T11:00:00Z') });
    // Still waiting, an account, and another campaign's.
    await row('waiting', { status: 'PENDING' });
    await row('account', { person_type: 'USER', lead_type: null, lead_id: null });
    await row('other', { campaign_id: 'c2' });
    const page = await Query.marketingCampaignRecipientsTable(null, { campaign_id: 'c1' }, as(role));
    expect(page).toMatchObject({
      total: 1,
      rows: [{ name: 'Asha', email, lead_type: 'VENUE_LEAD', lead_id: String(asha.lead_id), status: 'SENT', reason: '', opened_at: '2026-11-30T10:00:00.000Z', clicked_at: '2026-11-30T11:00:00.000Z' }],
    });
    await row('left', { status: 'SKIPPED', reason_code: 'OPTED_OUT' });
    const left = await Query.marketingCampaignRecipientsTable(null, { campaign_id: 'c1', query: { filters: [{ field: 'status', op: 'eq', value: 'SKIPPED' }] } }, as(role));
    expect(left.rows).toEqual([expect.objectContaining({ status: 'SKIPPED', reason: 'OPTED_OUT', opened_at: null, clicked_at: null })]);
  });

  it.each([
    ['SUPER_ADMIN', '+919876543210'],
    ['CRM_MANAGER', '+919876543210'],
    ['MARKETING_MANAGER', '******3210'],
  ])('%s sees a WhatsApp lead’s number as %s, before and after a list is saved', async (role, phone) => {
    await waLead('919876543210', { name: 'Ravi' });
    const definition = define(['WA_USER_LEAD']);
    const { id } = await audienceListService.createCrm({ ...crmInput, definition });
    for (const page of [
      await Crm.Query.crmAudiencePreviewTable(null, { definition }, as(role)),
      await Crm.Query.crmAudienceMembersTable(null, { list_id: id }, as(role)),
    ]) {
      expect(page.rows.map((row) => [row.name, row.email, row.phone])).toEqual([['Ravi', '', phone]]);
    }
  });

  it('cannot be searched for, saved with the list or in its table, by a marketer who sees them masked', async () => {
    await host('One', { contacts: [contact({ email: 'asha@example.com', mobile_number: '9876543210' })] });
    await waLead('919876543210', { name: 'Ravi' });
    const everybody = define(['HOST_LEAD', 'WA_USER_LEAD']);
    for (const search of ['asha@', '98765', '919876543210']) {
      const saved = await Crm.Query.crmAudiencePreviewTable(null, { definition: { ...everybody, search } }, as('MARKETING_MANAGER'));
      const table = await Crm.Query.crmAudiencePreviewTable(null, { definition: everybody, query: { search } }, as('MARKETING_MANAGER'));
      expect([search, saved.total, table.total]).toEqual([search, 0, 0]);
    }
    expect((await Crm.Query.crmAudiencePreviewTable(null, { definition: everybody }, as('MARKETING_MANAGER'))).total).toBe(2);
  });

  it('are never in full for a marketer who is also something else that may not read the CRM', async () => {
    await host('One', { contacts: [contact({ email: 'asha@example.com' })] });
    const page = await Crm.Query.crmAudiencePreviewTable(null, { definition: DEFINITION }, as('MARKETING_MANAGER', 'CITY_ADMIN', 'COMMUNICATIONS_MANAGER'));
    expect(page.rows[0].email).toBe('a***@example.com');
  });
});

describe('a WhatsApp campaign that went to leads', () => {
  const lead = new Types.ObjectId();
  const row = (over: Record<string, unknown>) =>
    WaCampaignRecipientModel.create({ campaign_id: 'wa1', name: 'Asha', destination: '919876543210', status: 'SENT', lead_type: 'VENUE_LEAD', lead_id: lead, ...over });
  const campaignTo = (audience_list_id: string) =>
    WaCampaignModel.create({ campaign_id: 'wa1', name: 'Blast', wa_campaign_name: 'offer', audience: 'AUDIENCE_LIST', audience_list_id, status: 'SENT' });
  const recipients: Call = (ctx) => waCampaignResolvers.Query.waCampaignRecipients(null, { campaign_id: 'wa1' }, ctx);
  const csv: Call = (ctx) => waCampaignResolvers.Query.waCampaignRecipientsCsv(null, { campaign_id: 'wa1' }, ctx);
  const retry: Call = (ctx) => waCampaignResolvers.Mutation.retryWaCampaign(null, { campaign_id: 'wa1' }, ctx);

  it('is read by whoever sends to leads and from the logs, and by no city admin', async () => {
    await campaignTo((await crmList()).id);
    await row({});
    for (const call of [recipients, csv]) {
      expect(await verdicts(call, ['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER', LOGS_READER])).toEqual(all(['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER', LOGS_READER], 'ALLOWED'));
      expect(await verdicts(call, ['CITY_ADMIN', 'USER'])).toEqual(all(['CITY_ADMIN', 'USER'], 'FORBIDDEN'));
    }
  });

  it('is not retried by a city admin', async () => {
    await campaignTo((await crmList()).id);
    expect(await codeOf(retry, as('CITY_ADMIN'))).toBe('FORBIDDEN');
    expect(await codeOf(retry, as('USER'))).toBe('FORBIDDEN');
    expect(await codeOf(retry, makeContext())).toBe('UNAUTHENTICATED');
    // Let in, and refused for its own reason: there is no key to send with here.
    expect(await codeOf(retry, as('COMMUNICATIONS_MANAGER'))).toBe('BAD_USER_INPUT');
  });

  it('stays closed once the list it went to is deleted', async () => {
    await campaignTo(String(new Types.ObjectId()));
    expect(await codeOf(recipients, as('CITY_ADMIN'))).toBe('ALLOWED');
    await row({});
    expect(await codeOf(recipients, as('CITY_ADMIN'))).toBe('FORBIDDEN');
  });

  it('shows the numbers to the CRM’s own seats, and the last four digits to the others', async () => {
    await campaignTo((await crmList()).id);
    await row({});
    const shown = async (role: string) => {
      const page = await waCampaignResolvers.Query.waCampaignRecipients(null, { campaign_id: 'wa1' }, as(role));
      const file = await waCampaignResolvers.Query.waCampaignRecipientsCsv(null, { campaign_id: 'wa1' }, as(role));
      return [page.rows[0].destination, file.split('\n')[1].split(',')[1]];
    };
    expect(await shown('SUPER_ADMIN')).toEqual(['919876543210', '"919876543210"']);
    expect(await shown('COMMUNICATIONS_MANAGER')).toEqual(['******3210', '"******3210"']);
    expect(await shown(LOGS_READER)).toEqual(['******3210', '"******3210"']);
  });

  it('cannot be searched by a number the reader is not shown', async () => {
    await campaignTo((await crmList()).id);
    await row({});
    const found = async (role: string, search: string) =>
      (await waCampaignResolvers.Query.waCampaignRecipients(null, { campaign_id: 'wa1', query: { search } }, as(role))).total;
    expect(await found('SUPER_ADMIN', '9876543210')).toBe(1);
    expect(await found('COMMUNICATIONS_MANAGER', '9876543210')).toBe(0);
    expect(await found('COMMUNICATIONS_MANAGER', 'Asha')).toBe(1);
  });

  it('one that went to members is everybody’s it was, numbers and all', async () => {
    await campaignTo((await memberList()).id);
    await row({ lead_type: null, lead_id: null, user_id: new Types.ObjectId() });
    const page = await waCampaignResolvers.Query.waCampaignRecipients(null, { campaign_id: 'wa1' }, as('CITY_ADMIN'));
    expect(page.rows[0].destination).toBe('919876543210');
  });
});

describe('lists of accounts', () => {
  const ADMINS = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];
  const REFUSED = ['CRM_MANAGER', 'COMMUNICATIONS_MANAGER', 'MARKETING_EDITOR', 'USER'];

  it('are still every marketing admin’s, and a CRM seat alone does not open them', async () => {
    const { id } = await memberList();
    const calls: Call[] = [
      (ctx) => Query.audienceListsTable(null, {}, ctx),
      (ctx) => Query.audienceListsTable(null, { kind: 'IN_APP' }, ctx),
      (ctx) => Query.audienceList(null, { id }, ctx),
      (ctx) => Mutation.duplicateAudienceListAsFixed(null, { id, name: 'Copy' }, ctx),
      (ctx) => Mutation.createAudienceList(null, { input: { name: 'New', owner: 'Asha', mode: 'FIXED' } }, ctx),
      (ctx) => Query.audienceListMembersTable(null, { list_id: id }, ctx),
    ];
    for (const call of calls) {
      expect(await verdicts(call, ADMINS)).toEqual(all(ADMINS, 'ALLOWED'));
      expect(await verdicts(call, REFUSED)).toEqual(all(REFUSED, 'FORBIDDEN'));
    }
  });

  it('whoever may own a list of either kind can be offered the owners', async () => {
    const owners: Call = (ctx) => Query.audienceListOwners(null, {}, ctx);
    const may = [...ADMINS, 'CRM_MANAGER'];
    expect(await verdicts(owners, may)).toEqual(all(may, 'ALLOWED'));
    expect(await codeOf(owners, as('COMMUNICATIONS_MANAGER'))).toBe('FORBIDDEN');
  });

  it('a list that does not exist is nothing to a marketing admin, and refused to a CRM seat', async () => {
    const gone = String(new Types.ObjectId());
    expect(await Query.audienceList(null, { id: gone }, as('MARKETING_MANAGER'))).toBeNull();
    expect(await codeOf((ctx) => Query.audienceList(null, { id: gone }, ctx), as('CRM_MANAGER'))).toBe('FORBIDDEN');
  });
});

describe('the lists a dropdown is offered', () => {
  const offered = async (role: string, kinds?: ('IN_APP' | 'CRM')[] | null) => (await Query.audienceLists(null, { kinds }, as(role))).map((list) => list.kind).sort();

  beforeEach(async () => {
    await crmList();
    await memberList();
  });

  it('are lists of accounts unless more was asked for, whoever asks', async () => {
    for (const role of ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'COMMUNICATIONS_MANAGER', LOGS_READER]) {
      expect(await offered(role)).toEqual(['IN_APP']);
      expect(await offered(role, null)).toEqual(['IN_APP']);
    }
  });

  it('include lists of leads only for a seat that sends to them', async () => {
    for (const role of ['SUPER_ADMIN', 'MARKETING_MANAGER', 'COMMUNICATIONS_MANAGER', LOGS_READER]) {
      expect(await offered(role, ['IN_APP', 'CRM'])).toEqual(['CRM', 'IN_APP']);
      expect(await offered(role, ['CRM'])).toEqual(['CRM']);
    }
    expect(await offered('CITY_ADMIN', ['IN_APP', 'CRM'])).toEqual(['IN_APP']);
  });

  it('asking for lists of leads alone gives a city admin none, rather than all of them', async () => {
    expect(await offered('CITY_ADMIN', ['CRM'])).toEqual([]);
    expect(await offered('CITY_ADMIN', [])).toEqual([]);
  });

  it('are refused to everybody outside marketing, communications and the logs', async () => {
    for (const role of ['MARKETING_EDITOR', 'FINANCE_MANAGER', 'USER']) {
      expect(await codeOf((ctx) => Query.audienceLists(null, { kinds: ['CRM'] }, ctx), as(role))).toBe('FORBIDDEN');
    }
  });
});

describe('sending to leads', () => {
  const input = (audience_list_id: string) => ({
    name: 'Lead mail',
    channel: 'EMAIL',
    audience: 'AUDIENCE_LIST',
    audience_list_id,
    subject: 'Hello',
    mjml: '<mjml><mj-body><mj-section><mj-column><mj-text>Hello there</mj-text></mj-column></mj-section></mj-body></mjml>',
  });

  it('an email campaign to a list of leads needs the seat that may build one', async () => {
    const created = jest.spyOn(marketingService, 'create').mockResolvedValue({} as never);
    const leads = await crmList();
    const members = await memberList();
    const create = (id: string): Call => (ctx) => Mutation.createMarketingCampaign(null, { input: input(id) }, ctx);
    try {
      expect(await verdicts(create(leads.id), ['SUPER_ADMIN', 'MARKETING_MANAGER'])).toEqual(all(['SUPER_ADMIN', 'MARKETING_MANAGER'], 'ALLOWED'));
      expect(created).toHaveBeenCalledTimes(2);
      // CITY_ADMIN may send any other campaign, and CRM_MANAGER none at all.
      const no = ['CITY_ADMIN', 'CRM_MANAGER', 'COMMUNICATIONS_MANAGER', 'USER'];
      expect(await verdicts(create(leads.id), no)).toEqual(all(no, 'FORBIDDEN'));
      expect(created).toHaveBeenCalledTimes(2);
      expect(await codeOf(create(members.id), as('CITY_ADMIN'))).toBe('ALLOWED');
    } finally {
      created.mockRestore();
    }
  });

  it('a saved campaign is sent by the same seats, whoever wrote it', async () => {
    const sent = jest.spyOn(marketingService, 'send').mockResolvedValue({} as never);
    const leads = await crmList();
    const members = await memberList();
    const save = (campaign_id: string, audience_list_id: string) => MarketingCampaignModel.create({ ...input(audience_list_id), campaign_id, status: 'DRAFT' });
    await save('to-leads', leads.id);
    await save('to-members', members.id);
    const send = (campaign_id: string): Call => (ctx) => Mutation.sendMarketingCampaign(null, { campaign_id }, ctx);
    try {
      expect(await verdicts(send('to-leads'), ['CITY_ADMIN', 'CRM_MANAGER', 'USER'])).toEqual(all(['CITY_ADMIN', 'CRM_MANAGER', 'USER'], 'FORBIDDEN'));
      expect(sent).not.toHaveBeenCalled();
      expect(await codeOf(send('to-leads'), as('MARKETING_MANAGER'))).toBe('ALLOWED');
      expect(await codeOf(send('to-members'), as('CITY_ADMIN'))).toBe('ALLOWED');
      expect(sent.mock.calls.map(([id]) => id)).toEqual(['to-leads', 'to-members']);
    } finally {
      sent.mockRestore();
    }
  });

  it('a WhatsApp message to leads, or its cost, needs a seat that works with them', async () => {
    const send = jest.spyOn(waCampaignService, 'send').mockResolvedValue({} as never);
    const reach = jest.spyOn(waCampaignService, 'reach').mockResolvedValue(3);
    const leads = await crmList();
    const members = await memberList();
    const sendTo = (audience_list_id: string): Call => (ctx) => waCampaignResolvers.Mutation.sendWaCampaign(null, { input: { audience: 'AUDIENCE_LIST', audience_list_id } }, ctx);
    const reachOf = (audience_list_id: string): Call => (ctx) => waCampaignResolvers.Query.waCampaignReach(null, { audience: 'AUDIENCE_LIST', audience_list_id }, ctx);
    try {
      for (const call of [sendTo(leads.id), reachOf(leads.id)]) {
        expect(await verdicts(call, ['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER'])).toEqual(all(['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER'], 'ALLOWED'));
        expect(await verdicts(call, ['CITY_ADMIN', 'MARKETING_MANAGER', 'CRM_MANAGER', LOGS_READER])).toEqual(
          all(['CITY_ADMIN', 'MARKETING_MANAGER', 'CRM_MANAGER', LOGS_READER], 'FORBIDDEN')
        );
      }
      expect(send).toHaveBeenCalledTimes(2);
      expect(reach).toHaveBeenCalledTimes(2);
      expect(await codeOf(sendTo(members.id), as('CITY_ADMIN'))).toBe('ALLOWED');
      expect(await codeOf(reachOf(members.id), as('CITY_ADMIN'))).toBe('ALLOWED');
    } finally {
      send.mockRestore();
      reach.mockRestore();
    }
  });
});
