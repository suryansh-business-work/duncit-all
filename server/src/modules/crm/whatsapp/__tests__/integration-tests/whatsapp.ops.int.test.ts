import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import type { AuthUser } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import { openaiChat } from '@services/openai/openai.client';
import { sends, startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { WaContactModel, WaGroupModel, WaUserLeadModel } from '../../whatsapp.model';
import { WaBroadcastModel, WaGatewayLogModel } from '../../whatsapp.model.ops';
import { splitPhone, phoneCountry } from '../../whatsapp.country';
import { toContact, toExtraction, toUserLead } from '../../whatsapp.map';
import { waLogs } from '../../whatsapp.logs';
import { actor, waLeadOpsResolvers } from '../../whatsapp.ops.resolver';
import { waLeadsResolvers } from '../../whatsapp.resolver';
import { whatsappData } from '../../whatsapp.data';

jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));

/** The GraphQL surface: who may call it, and that each operation reaches what it names. */
let gw: FakeGateway;
const manager = makeContext({ id: new Types.ObjectId().toString(), roles: ['CRM_MANAGER'], email: 'agent@example.com' });
const member = makeContext({ id: new Types.ObjectId().toString(), roles: ['USER'] });
const nobody = makeContext(null as never);

type Resolver = (p: unknown, a: any, ctx: any) => Promise<any>;
const Q = waLeadOpsResolvers.Query as unknown as Record<string, Resolver>;
const M = waLeadOpsResolvers.Mutation as unknown as Record<string, Resolver>;
const LQ = waLeadsResolvers.Query as unknown as Record<string, Resolver>;
const LM = waLeadsResolvers.Mutation as unknown as Record<string, Resolver>;

beforeEach(async () => {
  gw = await startFakeGateway();
});
afterEach(stopFakeGateway);

describe('permissions', () => {
  const names = [...Object.keys(Q).map((n) => [n, Q[n]] as const), ...Object.keys(M).map((n) => [n, M[n]] as const)];

  it.each(names)('%s refuses a member and a signed-out caller before doing anything', async (_name, resolver) => {
    const args = { id: new Types.ObjectId().toString(), ids: [], phone: '919811112222', input: {}, selection: {}, prompt: 'x', action: 'START', group_jid: 'g' };
    await expect(resolver(null, args, member)).rejects.toThrow('Access Denied');
    await expect(resolver(null, args, nobody)).rejects.toThrow();
    expect(gw.calls).toHaveLength(0);
  });
});

describe('operations', () => {
  it('takes a person from extracted contact to lead to message', async () => {
    const contact = await WaContactModel.create({ connection_key: 'default', contact_jid: '919811112222@c.us', phone: '919811112222', display_name: 'Asha', groups: [{ jid: 'g1', name: 'Runners' }] });
    await UserModel.collection.insertOne({
      _id: new Types.ObjectId(manager.user?.id),
      profile: { first_name: 'Meera', last_name: 'S' },
      auth: { email: 'agent@example.com' },
      metadata: { deleted_at: null },
    } as never);

    expect(await Q.waContact(null, { id: String(contact._id) }, manager)).toMatchObject({ display_name: 'Asha', is_lead: false, groups: [{ jid: 'g1', name: 'Runners', is_admin: false, community_name: null }] });
    expect(await M.waAddContactsToLeads(null, { input: { selection: { ids: [String(contact._id)] } } }, manager)).toMatchObject({ added: 1 });
    expect(await Q.waCountLeads(null, {}, manager)).toBe(1);

    const list = await M.waSaveLeadList(null, { input: { name: 'VIP' } }, manager);
    const [lead] = (await LQ.waUserLeads(null, {}, manager)).items;
    expect(await M.waBulkUpdateLeads(null, { input: { selection: { ids: [lead.id] }, add_list_ids: [list.id], do_not_campaign: true } }, manager)).toBe(1);
    expect(await LQ.waUserLead(null, { id: lead.id }, manager)).toMatchObject({ list_ids: [list.id], do_not_campaign_by: 'Meera S' });

    expect(await M.waSendMessage(null, { input: { phone: lead.phone, kind: 'TEXT', text: 'Hi' } }, manager)).toMatchObject({ status: 'SENT', sent_by_name: 'Meera S' });
    expect(await Q.waMessages(null, { phone: lead.phone }, manager)).toMatchObject({ total: 1 });
    expect(await Q.waLeadLists(null, {}, manager)).toEqual([expect.objectContaining({ leads_count: 1, sendable_count: 0 })]);
    expect(await M.waDeleteLeadList(null, { id: list.id }, manager)).toBe(true);
    expect((await Q.waLeadFacets(null, {}, manager)).stages[0]).toMatchObject({ value: 'CONTACTED' });
    expect((await Q.waContactFacets(null, {}, manager)).groups).toHaveLength(1);
    expect(await Q.waContact(null, { id: new Types.ObjectId().toString() }, manager)).toBeNull();
  });

  it('runs a bulk send and the sending limits', async () => {
    await WaUserLeadModel.create({ connection_key: 'default', phone: '919811112222' });
    const selection = { all_matching: true, query: {} };
    expect(await Q.waPreviewBroadcast(null, { selection, text: 'Hi' }, manager)).toMatchObject({ eligible: 1 });
    const made = await M.waCreateBroadcast(null, { input: { name: 'A', selection, kind: 'TEXT', text: 'Hi' } }, manager);
    expect((await M.waSetBroadcastStatus(null, { id: made.id, action: 'START' }, manager)).status).toBe('RUNNING');
    expect(await M.waPauseAllBroadcasts(null, {}, manager)).toBe(1);
    expect(await Q.waBroadcast(null, { id: made.id }, manager)).toMatchObject({ status: 'PAUSED' });
    expect((await Q.waBroadcasts(null, {}, manager)).total).toBe(1);
    expect((await Q.waBroadcastRecipients(null, { id: made.id }, manager)).total).toBe(1);
    expect(await Q.waSafety(null, {}, manager)).toMatchObject({ daily_limit: 60 });
    await expect(M.waSaveSafety(null, { input: { daily_limit: 9999 } }, manager)).rejects.toThrow();
    expect(await WaBroadcastModel.countDocuments()).toBe(1);
  });

  it('reads groups, numbers, media and logs', async () => {
    await WaGroupModel.create({ connection_key: 'default', group_jid: 'g1@g.us', name: 'Runners' });
    gw.groupDetail['g1@g.us'] = { participants: [{ id: '919811112222@c.us' }] };
    expect(await M.waSyncGroupMembers(null, { group_jid: 'g1@g.us' }, manager)).toBe(1);
    expect(await M.waResolveHiddenNumbers(null, {}, manager)).toBe(0);
    expect(await M.waSyncMessages(null, { phone: '919811112222' }, manager)).toBe(0);
    expect(await Q.waMessageMedia(null, { id: new Types.ObjectId().toString() }, manager)).toBeNull();
    expect(await Q.waProfilePicture(null, { phone: '919811112222' }, manager)).toBeNull();
    expect(await M.waCheckNumber(null, { id: new Types.ObjectId().toString() }, manager)).toBeNull();
    expect(await Q.waAiJob(null, {}, manager)).toBeNull();
    expect(await M.waCancelAiTagging(null, {}, manager)).toBeNull();

    const log = await WaGatewayLogModel.create({ connection_key: 'default', level: 'ERROR', source: 'send', code: 'X', message: 'm', fingerprint: 'f' });
    expect((await Q.waGatewayLogs(null, {}, manager)).total).toBe(1);
    expect(await Q.waLogSummary(null, {}, manager)).toMatchObject({ open_errors: 1 });
    expect(await M.waResolveGatewayLogs(null, { ids: [String(log._id)], note: 'ok' }, manager)).toBe(1);
    expect((await WaGatewayLogModel.findById(log._id).lean())?.resolved_by_name).toBe('agent@example.com');
  });

  it('lists communities, groups and contacts, with a query or without one', async () => {
    await WaGroupModel.create({ connection_key: 'default', group_jid: 'g1@g.us', name: 'Runners', community_jid: 'c1', community_name: 'Lucknow' });
    await WaContactModel.create({ connection_key: 'default', contact_jid: '919811112222@c.us', phone: '919811112222', display_name: 'Asha' });
    const { WaCommunityModel } = await import('../../whatsapp.model');
    await WaCommunityModel.create({ connection_key: 'default', community_jid: 'c1', name: 'Lucknow' });

    for (const args of [{}, { input: { page: 1 } }]) {
      expect((await LQ.waCommunities(null, args, manager)).items).toEqual([expect.objectContaining({ name: 'Lucknow' })]);
      expect((await LQ.waGroups(null, args, manager)).items).toEqual([expect.objectContaining({ name: 'Runners', community_name: 'Lucknow' })]);
      expect((await LQ.waContacts(null, args, manager)).items).toEqual([expect.objectContaining({ display_name: 'Asha' })]);
    }
    expect((await LQ.waContacts(null, { input: { search: 'nobody' } }, manager)).items).toEqual([]);
  });

  it('starts an extraction that reads messages only when asked to', async () => {
    const ended = async () => {
      for (let i = 0; i < 100 && (await LQ.waExtraction(null, {}, manager))?.status === 'RUNNING'; i += 1) await new Promise((r) => setTimeout(r, 20));
      return LQ.waExtraction(null, {}, manager);
    };
    expect(await LM.waStartExtraction(null, {}, manager)).toMatchObject({ status: 'RUNNING', read_messages: false });
    expect(await ended()).toMatchObject({ status: 'DONE' });
    expect(await LM.waStartExtraction(null, { input: { read_messages: true } }, manager)).toMatchObject({ read_messages: true });
    expect(await ended()).toMatchObject({ status: 'DONE', read_messages: true });
  });

  it('checks a lead’s number, previews with no text yet, and says when a lead could not be saved', async () => {
    const lead = await WaUserLeadModel.create({ connection_key: 'default', phone: '919811112222' });
    expect(await M.waCheckNumber(null, { id: String(lead._id) }, manager)).toMatchObject({ phone: '919811112222', number_status: 'ON_WHATSAPP' });
    const preview = await Q.waPreviewBroadcast(null, { selection: { ids: [String(lead._id)] } }, manager);
    expect(preview.sample[0].text).toBe('Reply STOP to not get these messages.');
    const { parseLeadsWorkbook } = await import('../../whatsapp.excel');
    expect(parseLeadsWorkbook(await LQ.waExportUserLeads(null, {}, manager))).toEqual([{ phone: '919811112222', name: '' }]);

    jest.spyOn(whatsappData, 'createLead').mockResolvedValueOnce(null);
    await expect(LM.waCreateUserLead(null, { input: { phone: '919811113333' } }, manager)).rejects.toThrow('The lead could not be saved.');
  });

  it('shows the Duncit account behind a lead’s number, and only to the CRM', async () => {
    await UserModel.collection.insertOne({
      profile: { first_name: 'Asha', last_name: 'R' },
      auth: { email: 'a@example.com', phone: { number: '9811112222', extension: '91' } },
      metadata: { deleted_at: null },
    } as never);
    const field = waLeadsResolvers.WaUserLead.duncit_user;
    expect(await field({ phone: '919811112222' }, {}, manager)).toMatchObject({ full_name: 'Asha R', matched_on: 'PHONE' });
    expect(await field({ phone: '919811112223' }, {}, manager)).toBeNull();
    expect(await field({ phone: '' }, {}, manager)).toBeNull();
    expect(() => field({ phone: '919811112222' }, {}, member)).toThrow('Access Denied');
  });

  it('exports what the view matches with the new columns, and edits a lead', async () => {
    const lead = await LM.waCreateUserLead(null, { input: { phone: '919811112222', name: 'Asha' } }, manager);
    await LM.waUpdateUserLead(null, { id: lead.id, input: { city: 'Lucknow', tags: ['yoga'] } }, manager);
    const book = await LQ.waExportUserLeads(null, { query: { advanced: { match: 'ALL', rules: [{ field: 'city', op: 'in', values: ['Lucknow'] }] } } }, manager);
    const { parseLeadsWorkbook } = await import('../../whatsapp.excel');
    expect(parseLeadsWorkbook(book)).toEqual([{ phone: '919811112222', name: 'Asha' }]);
    const none = await LQ.waExportUserLeads(null, { search: 'nobody' }, manager);
    expect(parseLeadsWorkbook(none)).toEqual([]);
    expect(await LM.waDeleteUserLeads(null, { ids: [lead.id] }, manager)).toBe(1);
    expect(sends(gw)).toHaveLength(0);
  });

  it('deletes a selection only for someone who may change the CRM', async () => {
    await LM.waCreateUserLead(null, { input: { phone: '919811112222', name: 'Asha' } }, manager);
    const args = { selection: { all_matching: true, query: {} }, expected: 1 };
    await expect(LM.waDeleteSelectedUserLeads(null, args, member)).rejects.toThrow('Access Denied');
    await expect(LM.waDeleteSelectedUserLeads(null, args, nobody)).rejects.toThrow();
    expect(await WaUserLeadModel.countDocuments()).toBe(1);
    expect(await LM.waDeleteSelectedUserLeads(null, args, manager)).toBe(1);
    expect(await WaUserLeadModel.countDocuments()).toBe(0);
  });
});

describe('the assistant', () => {
  const answer = (body: unknown) => (openaiChat as jest.Mock).mockResolvedValueOnce({ ok: true, content: JSON.stringify(body), model: 'm' });
  const rules = { match: 'ALL', rules: [{ field: 'city', op: 'in', values: ['Lucknow'] }] };

  it('is asked what the person asked, and its answer is handed back', async () => {
    const lead = await WaUserLeadModel.create({ connection_key: 'default', phone: '919811112222', name: 'Asha', city: 'Lucknow' });
    await waLogs.add({ level: 'ERROR', source: 'session', code: 'SESSION_LOST', message: 'Lost' });
    const [log] = (await waLogs.list({})).items;

    answer({ filter: rules, explanation: 'In Lucknow' });
    expect(await M.waAiFilter(null, { prompt: 'Lucknow ke log' }, manager)).toMatchObject({ matches: 1, explanation: 'In Lucknow' });
    answer({ lists: [{ name: 'Lucknow', filter: rules }] });
    expect(await M.waAiSuggestLists(null, {}, manager)).toEqual([expect.objectContaining({ name: 'Lucknow', leads_count: 1 })]);
    answer({ text: 'Come run with us' });
    expect(await M.waAiWriteMessage(null, { input: { goal: 'Invite' } }, manager)).toEqual({ text: 'Come run with us' });
    answer({ summary: 'Runs', intent: '', next_step: '', suggested_reply: '' });
    expect(await M.waAiLeadInsight(null, { id: String(lead._id) }, manager)).toMatchObject({ summary: 'Runs' });
    answer({ advice: 'Restart the connection.' });
    expect(await M.waExplainGatewayLog(null, { id: log.id }, manager)).toMatchObject({ id: log.id, ai_advice: 'Restart the connection.' });
  });

  it('tags groups in the background for whoever asked', async () => {
    await WaGroupModel.create({ connection_key: 'default', group_jid: 'g1@g.us', name: 'Runners' });
    answer({ groups: [] });
    const started = await M.waStartAiTagging(null, { input: { mode: 'GROUPS' } }, manager);
    expect(started).toMatchObject({ mode: 'GROUPS', status: 'RUNNING' });
    for (let i = 0; i < 100 && (await Q.waAiJob(null, {}, manager)).status === 'RUNNING'; i += 1) await new Promise((r) => setTimeout(r, 20));
    expect(await Q.waAiJob(null, {}, manager)).toMatchObject({ id: started.id, status: 'DONE', total: 1, tagged: 0 });
  });

  it('names an actor with no profile by their email, and leaves the name empty without one', async () => {
    const id = new Types.ObjectId().toString();
    expect(await actor({ id, email: 'agent@example.com' } as AuthUser)).toEqual({ id, name: 'agent@example.com' });
    expect(await actor({ id } as AuthUser)).toEqual({ id, name: '' });
  });
});

describe('rows and numbers', () => {
  it('gives every non-null field a value on rows stored before it existed', () => {
    const lead = toUserLead({ _id: 'x', phone: '1' });
    expect(lead).toMatchObject({ stage: 'NEW', tags: [], ai_tags: [], list_ids: [], number_status: 'UNKNOWN', messages_sent: 0, do_not_campaign: false, has_replied: false });
    const contact = toContact({ _id: 'x', contact_jid: 'j', push_name: 'p' });
    expect(contact).toMatchObject({ phone: '', number_hidden: true, display_name: 'p', groups: [], groups_count: 0 });
    const both = toUserLead({ _id: 'x', phone: '1', source_groups: [{ jid: 'g', name: 'Runners', community_name: 'Lucknow' }, { jid: 'h', name: 'Old' }] as never });
    expect(both.source_groups).toEqual([
      { jid: 'g', name: 'Runners', community_name: 'Lucknow' },
      { jid: 'h', name: 'Old', community_name: null },
    ]);
    expect(toExtraction({ _id: 'x', status: 'DONE' })).toMatchObject({ members: 0, hidden: 0, duncit_users: 0 });
    expect(toExtraction(null)).toBeNull();
  });

  it('splits a number by the longest calling code', () => {
    expect(splitPhone('919811112222')).toEqual({ code: '91', number: '9811112222', country: 'IN' });
    expect(splitPhone('971501234567')).toEqual({ code: '971', number: '501234567', country: 'AE' });
    expect(phoneCountry('13122855528')).toBe('US');
    expect(phoneCountry('')).toBe('');
  });
});
