import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { linkAccount, sends, startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { runBroadcastTick, runMessageTick, waBroadcasts } from '../../whatsapp.broadcast';
import { whatsappData } from '../../whatsapp.data';
import { extractAll, resolveHiddenNumbers, syncGroupMembers } from '../../whatsapp.extract';
import { syncNewMessages } from '../../whatsapp.ingest';
import { waLeads } from '../../whatsapp.leads';
import { waMessages } from '../../whatsapp.messages';
import { WaCommunityModel, WaConnectionModel, WaContactModel, WaExtractionJobModel, WaGroupModel, WaUserLeadModel } from '../../whatsapp.model';
import { WaBroadcastModel, WaGatewayLogModel, WaLeadMessageModel, WaRecipientModel, WaSafetyModel } from '../../whatsapp.model.ops';
import { waLeadOpsResolvers } from '../../whatsapp.ops.resolver';
import { waLeadsResolvers } from '../../whatsapp.resolver';
import { waSafety } from '../../whatsapp.safety';
import { forgetUpgrade, upgradeStoredData } from '../../whatsapp.upgrade';

/** What each of several linked accounts reads and sends, side by side. */
// The first test waits for every index to be built.
jest.setTimeout(30_000);
let gw: FakeGateway;
const FIRST = '918791234693';
const SECOND = '919811112222';
const ASHA = '919800000001';
const RAVI = '919800000002';
const me = { id: new Types.ObjectId().toString(), name: 'Agent' };
const manager = makeContext({ id: new Types.ObjectId().toString(), roles: ['CRM_MANAGER'], email: 'agent@example.com' });

type Resolver = (p: unknown, a: any, ctx: any) => Promise<any>;
const Q = { ...waLeadsResolvers.Query, ...waLeadOpsResolvers.Query } as unknown as Record<string, Resolver>;
const M = { ...waLeadsResolvers.Mutation, ...waLeadOpsResolvers.Mutation } as unknown as Record<string, Resolver>;

const person = (phone: string, extra: Record<string, unknown> = {}) => ({ id: `${phone}@c.us`, ...extra });
const group = (id: string, members: string[], extra: Record<string, unknown> = {}) => ({
  id: `${id}@g.us`,
  name: id,
  participants: members.map((phone) => ({ id: `${phone}@c.us` })),
  ...extra,
});
const contact = (phone: string) => WaContactModel.findOne({ phone }).lean();
const groupOf = (id: string) => WaGroupModel.findOne({ group_jid: `${id}@g.us` }).lean();
const runSend = { name: 'Run', selection: { all_matching: true, query: {} }, kind: 'TEXT', text: 'Hi', start: true };

beforeEach(async () => {
  gw = await startFakeGateway();
  forgetUpgrade();
  await linkAccount('a1', SECOND, 's2');
  gw.bySession.s2 = { session: { status: 'ready', engineLoaded: true, phone: SECOND }, groups: [], contacts: [], messages: [] };
});
afterEach(() => {
  stopFakeGateway();
  jest.restoreAllMocks();
});

describe('extraction', () => {
  beforeEach(() => {
    gw.groups = [
      group('Runners', [ASHA], { isAdmin: true, linkedParentJID: 'city@g.us' }),
      { id: 'city@g.us', name: 'City' },
    ];
    gw.contacts = [person(ASHA, { name: 'Asha', isMyContact: true })];
    gw.bySession.s2 = {
      ...gw.bySession.s2,
      groups: [group('Readers', [ASHA, RAVI], { linkedParentJID: 'books@g.us' }), { id: 'books@g.us', name: 'Books' }],
      contacts: [person(ASHA, { pushname: 'A.', isBlocked: true })],
    };
  });

  it('reads every connected account and keeps what each found', async () => {
    const counts = await extractAll();

    expect(counts).toMatchObject({ groups: 2, communities: 2, total: 3, processed: 3, valid: 2, duplicates: 1 });
    expect(await contact(ASHA)).toMatchObject({
      name: 'Asha',
      source_account: FIRST,
      accounts: [
        { phone: FIRST, is_my_contact: true, is_blocked: false },
        { phone: SECOND, is_my_contact: false, is_blocked: true },
      ],
      is_my_contact: true,
      is_blocked: true,
      groups_count: 2,
      groups: [expect.objectContaining({ name: 'Runners' }), expect.objectContaining({ name: 'Readers', community_name: 'Books' })],
      communities: [{ jid: 'city@g.us', name: 'City' }, { jid: 'books@g.us', name: 'Books' }],
    });
    expect(await contact(RAVI)).toMatchObject({ accounts: [expect.objectContaining({ phone: SECOND })], source_account: SECOND });
    expect(await groupOf('Runners')).toMatchObject({ is_admin: true, accounts: [{ phone: FIRST, is_admin: true }] });
    expect(await WaCommunityModel.findOne({ name: 'Books' }).lean()).toMatchObject({ accounts: [{ phone: SECOND }] });
  });

  it('reads one account alone, leaving what the other found as it is', async () => {
    await extractAll();
    gw.calls.length = 0;
    gw.groups = [];
    gw.contacts = [];
    await extractAll({ account: 'a1' });
    expect(gw.calls.every((call) => !call.path.includes('/sessions/s1/'))).toBe(true);
    expect((await contact(ASHA))?.groups.map((g) => g.name)).toEqual(['Runners', 'Readers']);
    expect((await contact(ASHA))?.communities.map((c) => c.name)).toEqual(['City', 'Books']);
  });

  it('stops naming an account in a group it left, and drops only that membership', async () => {
    await extractAll();
    gw.bySession.s2 = { ...gw.bySession.s2, groups: [group('Poets', [ASHA])], contacts: [person(ASHA)] };
    await extractAll({ account: 'a1' });
    expect((await groupOf('Readers'))?.accounts).toEqual([]);
    expect((await contact(ASHA))?.groups.map((g) => g.name)).toEqual(['Runners', 'Poets']);
  });

  it('keeps naming every account when a group list could not be read', async () => {
    await extractAll();
    gw.bySession.s2 = { ...gw.bySession.s2, failing: ['/groups?'] };
    await extractAll({ account: 'a1' });
    expect((await groupOf('Readers'))?.accounts).toEqual([{ phone: SECOND, is_admin: false }]);
    expect((await contact(ASHA))?.groups.map((g) => g.name)).toEqual(['Runners', 'Readers']);
    expect((await contact(ASHA))?.communities.map((c) => c.name)).toEqual(['City', 'Books']);
  });

  it('a group both accounts are in names both, and is one they are admin of when either is', async () => {
    gw.bySession.s2 = { ...gw.bySession.s2, groups: [group('Runners', [ASHA, RAVI])] };
    await extractAll();
    expect(await groupOf('Runners')).toMatchObject({
      is_admin: true,
      accounts: [{ phone: FIRST, is_admin: true }, { phone: SECOND, is_admin: false }],
    });
    expect((await contact(ASHA))?.groups).toHaveLength(1);
  });

  it('goes on to the next account when one cannot be read', async () => {
    gw.bySession.s2 = { ...gw.bySession.s2, failing: ['/groups?', '/contacts?'] };
    const counts = await extractAll();
    expect(counts).toMatchObject({ total: 1, groups: 1 });
    expect(await WaGatewayLogModel.findOne({ message: 'One account could not be read.' }).lean()).toMatchObject({ account_key: 'a1', level: 'ERROR' });
  });

  it('fails when no account can be read', async () => {
    gw.failing = ['/groups?', '/contacts?'];
    gw.bySession.s2 = { ...gw.bySession.s2, failing: ['/groups?', '/contacts?'] };
    await expect(extractAll()).rejects.toThrow(/groups: .* \| contacts: /);
  });

  it('a job tells which account it reads, and a cancel stops the accounts after it', async () => {
    const job = await WaExtractionJobModel.create({ connection_key: 'default' });
    const seen: string[] = [];
    const save = WaExtractionJobModel.updateOne.bind(WaExtractionJobModel);
    jest.spyOn(WaExtractionJobModel, 'updateOne').mockImplementation(((filter: never, update: { $set: Record<string, unknown> }) => {
      const { account_phone, accounts_done, accounts_total } = update.$set;
      if (account_phone) seen.push(`${String(account_phone)} ${String(accounts_done)}/${String(accounts_total)}`);
      return save(filter, update);
    }) as never);
    await whatsappData.runExtraction(String(job._id), {});
    expect([...new Set(seen)]).toEqual([`${FIRST} 0/2`, `${SECOND} 1/2`]);
    jest.restoreAllMocks();

    const cancelled = await WaExtractionJobModel.create({ connection_key: 'default', status: 'CANCELLED' });
    gw.calls.length = 0;
    await whatsappData.runExtraction(String(cancelled._id), {});
    expect(gw.calls.some((call) => call.path.includes('/sessions/s2/'))).toBe(false);
    expect(await WaExtractionJobModel.findById(cancelled._id).lean()).toMatchObject({ status: 'CANCELLED', phase: 'cancelled' });
  });

  it('starts for one account by its id, and refuses an account that is gone', async () => {
    jest.spyOn(whatsappData, 'runExtraction').mockResolvedValue(undefined);
    const job = await M.waStartExtraction(null, { input: { account_id: 'a1' } }, manager);
    expect(job).toMatchObject({ status: 'RUNNING', account_id: 'a1', account_phone: null, accounts_total: 1, accounts_done: 0 });
    expect(whatsappData.runExtraction).toHaveBeenCalledWith(job.id, { readMessages: false, account: 'a1' });
    await WaExtractionJobModel.deleteMany({});
    expect(await M.waStartExtraction(null, {}, manager)).toMatchObject({ account_id: null });
    await expect(M.waStartExtraction(null, { input: { account_id: 'gone' } }, manager)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('reads a group from an account that is in it', async () => {
    await extractAll();
    gw.calls.length = 0;
    gw.bySession.s2 = { ...gw.bySession.s2, groupDetail: { 'Readers@g.us': { participants: [{ id: `${RAVI}@c.us` }, { id: '919800000003@c.us' }] } } };
    await syncGroupMembers('Readers@g.us');
    expect(gw.calls.map((call) => call.path)).toEqual([expect.stringContaining('/sessions/s2/groups/')]);
    expect((await contact('919800000003'))?.accounts).toEqual([{ phone: SECOND, is_my_contact: false, is_blocked: false }]);
    expect((await contact(RAVI))?.accounts).toHaveLength(1);
  });

  it('looks up a hidden number from an account that knows the person, and joins the accounts of both rows', async () => {
    await WaContactModel.create([
      { connection_key: 'default', contact_jid: 'x@lid', number_hidden: true, accounts: [{ phone: SECOND }] },
      { connection_key: 'default', contact_jid: `${RAVI}@c.us`, phone: RAVI, accounts: [{ phone: FIRST }] },
    ]);
    gw.phones = { 'x@lid': RAVI };
    expect(await resolveHiddenNumbers()).toBe(1);
    expect(gw.calls[0].path).toContain('/sessions/s2/');
    expect((await contact(RAVI))?.accounts.map((a) => a.phone)).toEqual([FIRST, SECOND]);
  });

  it('works with an account whose number is not known yet', async () => {
    await WaConnectionModel.updateOne({ key: 'default' }, { $set: { phone: null } });
    await extractAll({ account: 'default' });
    expect(await contact(ASHA)).toMatchObject({ accounts: [], source_account: '', is_my_contact: true });
    expect(await groupOf('Runners')).toMatchObject({ accounts: [], is_admin: true });
  });
});

describe('showing one account', () => {
  beforeEach(async () => {
    await WaContactModel.create([
      { connection_key: 'default', contact_jid: 'a@c.us', phone: ASHA, country: 'IN', groups: [{ jid: 'g1', name: 'Runners' }], accounts: [{ phone: FIRST }, { phone: SECOND }] },
      { connection_key: 'default', contact_jid: 'b@c.us', phone: RAVI, country: 'IN', groups: [{ jid: 'g2', name: 'Readers' }], accounts: [{ phone: SECOND }] },
      { connection_key: 'default', contact_jid: 'c@c.us', phone: '919800000009' },
    ]);
    await WaGroupModel.create([
      { group_jid: 'g1', name: 'Runners', accounts: [{ phone: FIRST }] },
      { group_jid: 'g2', name: 'Readers', accounts: [{ phone: SECOND }] },
    ]);
    await WaCommunityModel.create([{ community_jid: 'c1', name: 'City', accounts: [{ phone: FIRST }] }, { community_jid: 'c2', name: 'Books' }]);
  });
  const names = async (query: string, input: Record<string, unknown>, key = 'name') =>
    (await Q[query](null, { input }, manager)).items.map((row: Record<string, unknown>) => row[key]);

  it('lists its people, groups and communities, and everything without a filter', async () => {
    expect(await names('waContacts', { account: FIRST }, 'phone')).toEqual([ASHA]);
    expect((await names('waContacts', { account: SECOND }, 'phone')).sort()).toEqual([ASHA, RAVI]);
    expect(await names('waContacts', {}, 'phone')).toHaveLength(3);
    expect(await names('waGroups', { account: SECOND })).toEqual(['Readers']);
    expect(await names('waCommunities', { account: FIRST })).toEqual(['City']);
    expect(await names('waContacts', { account: SECOND }, 'accounts')).toEqual(expect.arrayContaining([[FIRST, SECOND], [SECOND]]));
    expect(await names('waGroups', {}, 'accounts')).toEqual([[SECOND], [FIRST]]);
    expect(await names('waCommunities', {}, 'accounts')).toEqual([[], [FIRST]]);
  });

  it('counts the accounts whatever is shown, and the rest for the one shown', async () => {
    const all = await Q.waContactFacets(null, {}, manager);
    expect(all.accounts).toEqual([
      { value: SECOND, label: `+${SECOND}`, count: 2 },
      { value: FIRST, label: `+${FIRST}`, count: 1 },
    ]);
    expect(all.groups).toHaveLength(2);
    const one = await Q.waContactFacets(null, { account: FIRST }, manager);
    expect(one.accounts).toEqual(all.accounts);
    expect(one.groups).toEqual([{ value: 'g1', label: 'Runners', count: 1 }]);
    expect(one.countries).toEqual([{ value: 'IN', label: 'IN', count: 1 }]);
  });

  it('adds only its people to the leads, and finds the leads it brought', async () => {
    await waLeads.addContacts({ selection: { all_matching: true, query: { account: FIRST } } });
    expect((await WaUserLeadModel.find().lean()).map((l) => l.phone)).toEqual([ASHA]);
    await WaUserLeadModel.updateOne({ phone: ASHA }, { $set: { source_account: FIRST } });
    expect(await names('waUserLeads', { account: FIRST }, 'phone')).toEqual([ASHA]);
    expect(await names('waUserLeads', { account: SECOND }, 'phone')).toEqual([]);
  });
});

describe('messages', () => {
  const text = (body: string, extra: Record<string, unknown> = {}) => ({ phone: ASHA, kind: 'TEXT', text: body, ...extra });

  it('go out from the account asked for', async () => {
    const sent = await waMessages.send(text('Hi', { account_id: 'a1' }), me);
    expect(sends(gw)[0].path).toContain('/sessions/s2/');
    expect(sent.account_phone).toBe(SECOND);
  });

  it('stay on the account the person already talks with', async () => {
    await waMessages.send(text('Hi', { account_id: 'a1' }), me);
    await waMessages.send(text('Again'), me);
    expect(sends(gw).map((call) => call.path.includes('/sessions/s2/'))).toEqual([true, true]);
  });

  it('start from the account that found the lead, else the first', async () => {
    await WaUserLeadModel.create({ phone: ASHA, source_account: SECOND });
    await waMessages.send(text('Hi'), me);
    await waMessages.send({ ...text('Hi'), phone: RAVI }, me);
    expect(sends(gw).map((call) => /\/sessions\/(s\d)\//.exec(call.path)?.[1])).toEqual(['s2', 's1']);
  });

  it('are refused from an account that is not connected', async () => {
    await WaConnectionModel.updateOne({ key: 'a1' }, { $set: { status: 'DISCONNECTED' } });
    await expect(waMessages.send(text('Hi', { account_id: 'a1' }), me)).rejects.toThrow('Connect the WhatsApp number first');
    expect(sends(gw)).toHaveLength(0);
  });

  it('count against their own account only', async () => {
    await WaSafetyModel.create({ connection_key: 'default', daily_limit: 1, new_contacts_daily_limit: 1 });
    await waMessages.send(text('Hi', { account_id: 'default' }), me);
    await expect(waMessages.send(text('Hi', { account_id: 'default' }), me)).rejects.toThrow('sending limit is reached');
    await expect(waMessages.send(text('Hi', { account_id: 'a1' }), me)).resolves.toMatchObject({ status: 'SENT' });
    expect(await waSafety.get('a1')).toMatchObject({ account_id: 'a1', account_phone: SECOND, sent_today: 1, daily_limit: 1 });
    expect(await Q.waSafety(null, { account_id: 'default' }, manager)).toMatchObject({ account_id: 'default', sent_today: 1 });
  });

  it('stored before accounts were kept are the first account’s', async () => {
    await WaLeadMessageModel.collection.insertOne({ connection_key: 'default', phone: ASHA, direction: 'OUT', status: 'SENT', group_jid: null, sent_at: new Date() } as never);
    expect((await waSafety.get('default')).sent_today).toBe(1);
    expect((await waSafety.get('a1')).sent_today).toBe(0);
  });

  it('are read from every connected account, each with its own place', async () => {
    const now = Math.floor(Date.now() / 1000);
    gw.messages = [{ waMessageId: 'm1', chatId: `${ASHA}@c.us`, direction: 'incoming', body: 'One', type: 'text', timestamp: now }];
    gw.bySession.s2 = { ...gw.bySession.s2, messages: [{ waMessageId: 'm2', chatId: `${ASHA}@c.us`, direction: 'incoming', body: 'Two', type: 'text', timestamp: now }] };
    expect(await syncNewMessages()).toBe(2);
    expect((await waMessages.list(ASHA)).items.map((m) => [m.text, m.account_phone]).sort()).toEqual([['One', FIRST], ['Two', SECOND]]);
    const cursors = await WaSafetyModel.find().sort({ connection_key: 1 }).lean();
    expect(cursors.map((row) => [row.connection_key, row.message_cursor > 0])).toEqual([['a1', true], ['default', true]]);
  });

  it('one account that cannot be read does not hide the other’s chat', async () => {
    gw.failing = ['/history?'];
    gw.bySession.s2 = { ...gw.bySession.s2, failing: [], history: { [`${ASHA}@c.us`]: [{ id: 'h1', from: `${ASHA}@c.us`, body: 'Hello', type: 'text', timestamp: 1_790_000_000 }] } };
    expect(await waMessages.sync(ASHA)).toBe(1);
    expect(await WaGatewayLogModel.findOne({ source: 'messages' }).lean()).toMatchObject({ account_key: null });
    gw.bySession.s2 = { ...gw.bySession.s2, failing: ['/history?'] };
    await expect(waMessages.sync(ASHA)).rejects.toThrow('boom');
  });

  it('open their file on the account that holds it', async () => {
    const message = await WaLeadMessageModel.create({
      phone: ASHA, account_phone: SECOND, chat_jid: `${ASHA}@c.us`, direction: 'IN', kind: 'IMAGE', has_media: true, gateway_message_id: 'f1', status: 'RECEIVED', sent_at: new Date(),
    });
    await waMessages.media(String(message._id));
    expect(gw.calls.at(-1)?.path).toContain('/sessions/s2/');
  });
});

describe('bulk sends', () => {
  const limits = () => WaSafetyModel.create({ connection_key: 'default', send_from: '00:00', send_until: '23:59', min_gap_seconds: 20, max_gap_seconds: 20, check_numbers: true });
  const lead = (phone: string) => WaUserLeadModel.create({ phone, name: phone });

  beforeEach(async () => {
    await limits();
    await lead(ASHA);
    await lead(RAVI);
  });

  it('go out from their own account, each account at its own pace', async () => {
    const first = await waBroadcasts.create({ ...runSend, account_id: 'default' }, me);
    await WaUserLeadModel.updateMany({}, { $set: { last_sent_at: null } });
    const second = await waBroadcasts.create({ ...runSend, name: 'Second', account_id: 'a1' }, me);
    expect([first, second]).toMatchObject([{ account_id: 'default', account_phone: FIRST }, { account_id: 'a1', account_phone: SECOND }]);
    await WaSafetyModel.updateOne({ connection_key: 'default' }, { $set: { cooldown_days: 0 } });
    await runBroadcastTick();
    expect(sends(gw).map((call) => /\/sessions\/(s\d)\//.exec(call.path)?.[1])).toEqual(['s1', 's2']);
    // Both numbers now wait for their own gap.
    await runBroadcastTick();
    expect(sends(gw)).toHaveLength(2);
    await WaSafetyModel.updateOne({ connection_key: 'a1' }, { $set: { next_send_at: null } });
    await runBroadcastTick();
    expect(sends(gw).map((call) => /\/sessions\/(s\d)\//.exec(call.path)?.[1])).toEqual(['s1', 's2', 's2']);
  });

  it('check a number from the account that will write to it', async () => {
    await waBroadcasts.create({ ...runSend, account_id: 'a1' }, me);
    await runBroadcastTick();
    expect(gw.calls.find((call) => call.path.includes('/contacts/check/'))?.path).toContain('/sessions/s2/');
  });

  it('pause when their account was logged out for good', async () => {
    const created = await waBroadcasts.create({ ...runSend, account_id: 'a1' }, me);
    await WaConnectionModel.deleteOne({ key: 'a1' });
    await runBroadcastTick();
    expect(await WaBroadcastModel.findById(created.id).lean()).toMatchObject({ status: 'PAUSED', pause_reason: 'NOT_CONNECTED' });
    await expect(waBroadcasts.setStatus(created.id, 'RESUME')).rejects.toThrow('Connect the WhatsApp number first');
    expect(await waBroadcasts.get(created.id)).toMatchObject({ account_id: 'a1', account_phone: null, next_send_at: null });
    expect(await WaRecipientModel.countDocuments({ status: 'PENDING' })).toBe(2);
  });

  it('are previewed and started for the account asked for', async () => {
    await WaConnectionModel.updateOne({ key: 'a1' }, { $set: { status: 'DISCONNECTED' } });
    const preview = await Q.waPreviewBroadcast(null, { selection: runSend.selection, text: 'Hi {{name}}', account_id: 'a1' }, manager);
    expect(preview.warnings).toContain('NOT_CONNECTED');
    await expect(waBroadcasts.create({ ...runSend, account_id: 'a1' }, me)).rejects.toThrow('Connect the WhatsApp number first');
    expect((await waBroadcasts.preview(runSend.selection, 'Hi {{name}}')).warnings).not.toContain('NOT_CONNECTED');
  });

  it('keep a failure streak per account', async () => {
    gw.sendError = { status: 500, message: 'odd' };
    await waMessages.send({ phone: ASHA, kind: 'TEXT', text: 'Hi', account_id: 'a1' }, me);
    expect((await waSafety.get('a1')).consecutive_failures).toBe(1);
    expect((await waSafety.get('default')).consecutive_failures).toBe(0);
    expect(await WaGatewayLogModel.findOne({ source: 'send' }).lean()).toMatchObject({ account_key: 'a1', fingerprint: 'send:GATEWAY_ERROR::a1' });
  });
});

describe('watching the accounts', () => {
  it('tells which account was lost, and closes only its own problem when it is back', async () => {
    await WaSafetyModel.create([{ connection_key: 'default', last_status: 'CONNECTED' }, { connection_key: 'a1', last_status: 'CONNECTED' }]);
    gw.session = { status: 'failed', engineLoaded: true, lastError: 'gone' };
    gw.bySession.s2 = { ...gw.bySession.s2, session: { status: 'failed', engineLoaded: true, lastError: 'gone' } };
    await runMessageTick();
    const lost = () => WaGatewayLogModel.find({ code: 'SESSION_LOST', resolved_at: null }).sort({ account_key: 1 }).lean();
    expect((await lost()).map((row) => [row.account_key, row.detail])).toEqual([[null, `+${FIRST} gone`], ['a1', `+${SECOND} gone`]]);
    gw.bySession.s2 = { ...gw.bySession.s2, session: { status: 'ready', engineLoaded: true, phone: SECOND } };
    await runMessageTick();
    expect((await lost()).map((row) => row.account_key)).toEqual([null]);
    const listed = await Q.waGatewayLogs(null, { input: { filters: [{ field: 'is_open', op: 'is_true' }] } }, manager);
    expect(listed.items.map((row: { account_id: string | null }) => row.account_id)).toEqual([null]);
  });

  it('says to link again when the phone removed the device', async () => {
    await WaSafetyModel.create({ connection_key: 'a1', last_status: 'CONNECTED' });
    gw.bySession.s2 = { ...gw.bySession.s2, session: { status: 'qr_ready', engineLoaded: true } };
    await runMessageTick();
    expect(await WaGatewayLogModel.findOne({ code: 'SESSION_LOST' }).lean()).toMatchObject({ account_key: 'a1', action: 'RELINK', detail: `+${SECOND}` });
    expect(await WaConnectionModel.findOne({ key: 'a1' }).lean()).toMatchObject({ phone: null, connected_at: null });
  });

  it('switches off an unwatched QR on its round', async () => {
    await WaConnectionModel.create({ key: 'a2', session_id: 's3', status: 'CONNECTING', qr_seen_at: new Date(0) });
    gw.bySession.s3 = { session: { status: 'qr_ready', engineLoaded: true } };
    await runMessageTick();
    expect(await WaConnectionModel.countDocuments({ key: 'a2' })).toBe(0);
  });
});

describe('what was stored before several accounts could be linked', () => {
  it('names the account everything was extracted with, once', async () => {
    await WaContactModel.collection.insertMany([
      { connection_key: 'default', contact_jid: 'a@c.us', phone: ASHA, source_account: FIRST, is_my_contact: true, is_blocked: false, extracted_at: new Date() },
      { connection_key: 'default', contact_jid: 'b@c.us', phone: RAVI },
    ] as never);
    await WaGroupModel.collection.insertOne({ connection_key: 'default', group_jid: 'g1', is_admin: true } as never);
    await WaCommunityModel.collection.insertOne({ connection_key: 'default', community_jid: 'c1' } as never);
    await upgradeStoredData();
    expect((await contact(ASHA))?.accounts).toEqual([{ phone: FIRST, is_my_contact: true, is_blocked: false }]);
    expect((await contact(RAVI))?.accounts ?? []).toEqual([]);
    expect((await WaGroupModel.findOne().lean())?.accounts).toEqual([{ phone: FIRST, is_admin: true }]);
    expect((await WaCommunityModel.findOne().lean())?.accounts).toEqual([{ phone: FIRST }]);
    await WaGroupModel.updateOne({}, { $set: { accounts: [] } });
    await upgradeStoredData();
    expect((await WaGroupModel.findOne().lean())?.accounts).toEqual([]);
  });

  it('names the linked number when no contact says which account found it, and nothing when there is none', async () => {
    await WaGroupModel.collection.insertOne({ connection_key: 'default', group_jid: 'g1' } as never);
    await upgradeStoredData();
    expect((await WaGroupModel.findOne().lean())?.accounts.map((a) => a.phone)).toEqual([FIRST]);

    forgetUpgrade();
    await WaGroupModel.updateOne({}, { $set: { accounts: [] } });
    await WaConnectionModel.deleteMany({});
    await upgradeStoredData();
    expect((await WaGroupModel.findOne().lean())?.accounts).toEqual([]);
  });

  it('a contact extracted again before the upgrade keeps the account that found it', async () => {
    await WaContactModel.collection.insertOne({ connection_key: 'default', contact_jid: `${ASHA}@c.us`, phone: ASHA, source_account: FIRST } as never);
    gw.bySession.s2 = { ...gw.bySession.s2, contacts: [person(ASHA)] };
    await extractAll({ account: 'a1' });
    expect((await contact(ASHA))?.accounts.map((a) => a.phone)).toEqual([FIRST, SECOND]);
  });
});
