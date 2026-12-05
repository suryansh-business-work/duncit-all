import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { clubWaService } from '@modules/clubs/clubWhatsapp/clubWa.service';
import { linkAccount, startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { connectedAccounts, senderFor, waAccounts, withoutCompanions } from '../../whatsapp.accounts';
import { engineCanRun, opsOnlyOn } from '../../whatsapp.engines';
import { gatewayClient } from '../../whatsapp.gateway';
import { waGroups } from '../../whatsapp.groups';
import { WaConnectionModel, WaGroupModel } from '../../whatsapp.model';
import { waLeadsResolvers } from '../../whatsapp.resolver';
import { baileysClient, engineOfSession, sessionOfPath } from '../../whatsapp.routing';
import { whatsappService } from '../../whatsapp.service';

/**
 * Two engines, two gateways: an account linked on Baileys lives on the Baileys gateway, every call
 * about its session goes there, and what only Baileys can do (creating groups) is refused on a
 * whatsapp-web.js account with the accounts that can, before WhatsApp is asked anything.
 */
jest.setTimeout(30_000);

const FIRST = '918791234693';
const SECOND = '919811112222';
const BAILEYS = 'http://baileys.test';
const MASTER = 'master-0123456789abcdef0123456789abcdef';
const me = { id: new Types.ObjectId().toString(), name: 'Agent' };
const manager = makeContext({ id: new Types.ObjectId().toString(), roles: ['CRM_MANAGER'], email: 'agent@example.com' });
const by = { ...me, source: 'MANUAL' as const };

type Resolver = (p: unknown, a: any, ctx: any) => Promise<any>;
const Q = waLeadsResolvers.Query as unknown as Record<string, Resolver>;
const M = waLeadsResolvers.Mutation as unknown as Record<string, Resolver>;

let gw: FakeGateway;
const onBaileys = () => gw.calls.filter((call) => call.path.startsWith(BAILEYS));
/** Calls to the first (whatsapp-web.js) gateway, leaving out the key check every gateway load makes. */
const onFirst = () => gw.calls.filter((call) => call.path.startsWith('https://wa.test') && !call.path.endsWith('/auth/validate'));

/** A connected account on the Baileys gateway. */
const linkBaileys = (key: string, phone: string, sessionId: string) =>
  WaConnectionModel.create({ key, session_id: sessionId, status: 'CONNECTED', phone, engine: 'baileys', connected_at: new Date('2026-11-06T00:00:00Z') });

const prevBaileys = process.env.OPENWA_BAILEYS_INTERNAL_URL;
const prevMaster = process.env.OPENWA_API_MASTER_KEY;
beforeEach(async () => {
  process.env.OPENWA_BAILEYS_INTERNAL_URL = BAILEYS;
  process.env.OPENWA_API_MASTER_KEY = MASTER;
  gw = await startFakeGateway();
});
afterEach(() => {
  stopFakeGateway();
  jest.restoreAllMocks();
  if (prevBaileys === undefined) delete process.env.OPENWA_BAILEYS_INTERNAL_URL;
  else process.env.OPENWA_BAILEYS_INTERNAL_URL = prevBaileys;
  if (prevMaster === undefined) delete process.env.OPENWA_API_MASTER_KEY;
  else process.env.OPENWA_API_MASTER_KEY = prevMaster;
});

describe('the engines a server offers', () => {
  it('offers Baileys only when this stack runs its gateway, with what only each engine can do', async () => {
    const offered = await Q.waEngines(null, {}, manager);
    expect(offered.map((engine: { id: string; available: boolean }) => [engine.id, engine.available])).toEqual([
      ['whatsapp-web.js', true],
      ['baileys', true],
    ]);
    expect(offered[1].only_ops).toContain('GroupController_create');
    expect(offered[0].only_ops).toContain('MessageController_getChatHistory');
    delete process.env.OPENWA_BAILEYS_INTERNAL_URL;
    expect((await Q.waEngines(null, {}, manager))[1].available).toBe(false);
  });

  it('reads engine rules from the capability registry', () => {
    expect(engineCanRun('GroupController_create', 'baileys')).toBe(true);
    expect(engineCanRun('GroupController_create', 'whatsapp-web.js')).toBe(false);
    expect(engineCanRun('GroupController_create', null)).toBe(false);
    expect(engineCanRun('MessageController_sendText', 'whatsapp-web.js')).toBe(true);
    expect(engineCanRun('NotAnOperation', 'baileys')).toBe(true);
    expect(opsOnlyOn('baileys')).not.toContain('MessageController_getChatHistory');
  });
});

describe('linking an account on an engine', () => {
  it('creates the session on the Baileys gateway with the master key, and shows the engine', async () => {
    const added = await M.waAddAccount(null, { engine: 'baileys' }, manager);
    expect(added).toMatchObject({ engine: 'baileys', status: 'CONNECTING' });
    const created = onBaileys().find((call) => call.method === 'POST' && call.path === `${BAILEYS}/api/sessions`);
    expect(created?.body).toEqual({ name: `duncit-crm-${added.id}` });
    expect(onFirst().filter((call) => call.method === 'POST')).toEqual([]);
    expect((await WaConnectionModel.findOne({ key: added.id }).lean())?.engine).toBe('baileys');
  });

  it('links on whatsapp-web.js when no engine is asked for, as older builds do', async () => {
    const added = await M.waAddAccount(null, {}, manager);
    expect(added.engine).toBe('whatsapp-web.js');
    expect(onBaileys()).toEqual([]);
  });

  it('refuses an engine it does not know, and Baileys when this stack has no Baileys gateway', async () => {
    await expect(M.waAddAccount(null, { engine: 'wppconnect' }, manager)).rejects.toMatchObject({
      message: 'Pick an engine: whatsapp-web.js or baileys.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    delete process.env.OPENWA_BAILEYS_INTERNAL_URL;
    await expect(M.waAddAccount(null, { engine: 'baileys' }, manager)).rejects.toThrow('The Baileys WhatsApp engine is not set up on this server.');
    expect(gw.calls).toEqual([]);
  });

  it('moves a free place to the other engine, removing its unscanned session from the old gateway first', async () => {
    await WaConnectionModel.create({ key: 'a1', session_id: 's9', status: 'CONNECTING' });
    await linkAccount('a2', SECOND, 's2');
    await WaConnectionModel.create({ key: 'a3', session_id: '', status: 'DISCONNECTED' });
    await WaConnectionModel.create({ key: 'a4', session_id: '', status: 'DISCONNECTED' });
    const added = await waAccounts.add(me, 'baileys');
    expect(added).toMatchObject({ key: 'a1', engine: 'baileys' });
    expect(onFirst().map((call) => `${call.method} ${call.path.replace('https://wa.test/api', '')}`)).toEqual(['POST /sessions/s9/logout', 'DELETE /sessions/s9']);
    expect(onBaileys().some((call) => call.method === 'POST' && call.path.endsWith('/api/sessions'))).toBe(true);
  });

  it('keeps a free place already on the engine asked for', async () => {
    await WaConnectionModel.create({ key: 'b1', session_id: '', status: 'DISCONNECTED', engine: 'baileys' });
    await linkAccount('a2', SECOND, 's2');
    await linkAccount('a3', '919800000003', 's3');
    await linkAccount('a4', '919800000004', 's4');
    const added = await waAccounts.add(me, 'baileys');
    expect(added.key).toBe('b1');
    expect(onFirst().filter((call) => call.method !== 'GET')).toEqual([]);
  });

  it('leaves the free place as it was when the old gateway does not answer', async () => {
    await WaConnectionModel.create({ key: 'a1', session_id: 's9', status: 'CONNECTING' });
    gw.refusing = { '/sessions/s9': { status: 500, message: 'down' } };
    await expect(waAccounts.add(me, 'baileys')).rejects.toThrow('the free place could not be switched to another engine');
    expect(await WaConnectionModel.findOne({ key: 'a1' }).lean()).toMatchObject({ engine: 'whatsapp-web.js', session_id: 's9' });
  });

  it('points to the QR when a pairing code is asked for a number already linked', async () => {
    await linkBaileys('b1', '', 'sb');
    await expect(waAccounts.pairingCode('b1', FIRST)).rejects.toThrow('To link it on the other engine too, scan the QR instead.');
  });
});

describe('routing calls to the gateway of the session', () => {
  it('sends a Baileys account’s calls to the Baileys gateway and the rest to the first', async () => {
    await linkBaileys('b1', SECOND, 'sb');
    const client = await gatewayClient();
    await client.getSession('sb');
    await client.getSession('s1');
    await client.call({ method: 'GET', path: '/sessions/sb/labels' });
    await client.call({ method: 'GET', path: '/stats/sessions', query: { sessionId: 'sb' } });
    await client.call({ method: 'POST', path: '/audit', body: { sessionId: 'sb' } });
    await client.call({ method: 'GET', path: '/health' });
    await client.listSessions();
    expect(onBaileys().map((call) => call.path.replace(`${BAILEYS}/api`, '').split('?')[0])).toEqual(['/sessions/sb', '/sessions/sb/labels', '/stats/sessions', '/audit']);
    expect(onFirst().map((call) => call.path.replace('https://wa.test/api', ''))).toEqual(['/sessions/s1', '/health', '/sessions']);
  });

  it('routes every session method of the client', async () => {
    await linkBaileys('b1', SECOND, 'sb');
    const client = await gatewayClient();
    const g = '1203630@g.us';
    await Promise.all([
      client.startSession('sb'),
      client.stopSession('sb'),
      client.logoutSession('sb'),
      client.deleteSession('sb'),
      client.getQr('sb'),
      client.requestPairingCode('sb', SECOND),
      client.listGroups('sb'),
      client.getGroup('sb', g),
      client.listContacts('sb'),
      client.getContact('sb', '91@c.us'),
      client.listGroupsWithMembers('sb'),
      client.resolvePhone('sb', '1@lid'),
      client.profilePicture('sb', '91@c.us'),
      client.checkNumber('sb', SECOND),
      client.history('sb', '91@c.us', 5),
      client.messagesSince('sb', 0, 0),
      client.messageMedia('sb', '91@c.us', 'm1'),
      client.sendText('sb', '91@c.us', 'hi'),
      client.sendMedia('sb', 'image', { chatId: '91@c.us', url: 'https://x.test/a.jpg' }),
      client.createGroup('sb', 'Team', ['91@c.us']),
      client.addParticipants('sb', g, ['91@c.us']),
      client.removeParticipants('sb', g, ['91@c.us']),
      client.promoteParticipants('sb', g, ['91@c.us']),
      client.demoteParticipants('sb', g, ['91@c.us']),
      client.setGroupSubject('sb', g, 'New'),
      client.setGroupDescription('sb', g, 'About'),
      client.setGroupPicture('sb', g, 'https://x.test/p.jpg'),
      client.groupInviteLink('sb', g),
      client.revokeGroupInvite('sb', g),
    ]);
    expect(onFirst()).toEqual([]);
    expect(onBaileys()).toHaveLength(29);
  });

  it('keeps keys, validation and session creation on the first gateway', async () => {
    const client = await gatewayClient();
    const validationsBefore = gw.calls.filter((call) => call.path === 'https://wa.test/api/auth/validate').length;
    await client.createApiKey('Duncit CRM', 'admin');
    await client.validateKey();
    await client.createSession('duncit-crm-x');
    expect(onBaileys()).toEqual([]);
    expect(onFirst()).toHaveLength(2);
    expect(gw.calls.filter((call) => call.path === 'https://wa.test/api/auth/validate')).toHaveLength(validationsBefore + 1);
  });

  it('talks to one gateway only when an engine is named', async () => {
    await linkBaileys('b1', SECOND, 'sb');
    await (await gatewayClient('whatsapp-web.js')).getSession('sb');
    await (await gatewayClient('baileys')).getSession('s1');
    expect(onFirst().map((call) => call.path)).toEqual(['https://wa.test/api/sessions/sb']);
    expect(onBaileys().map((call) => call.path)).toEqual([`${BAILEYS}/api/sessions/s1`]);
  });

  it('knows each session’s engine, rows from before engines included', async () => {
    await WaConnectionModel.collection.insertOne({ key: 'old', session_id: 'sOld', status: 'CONNECTED', phone: '919800000001' });
    await linkBaileys('b1', SECOND, 'sb');
    expect(await engineOfSession('sb')).toBe('baileys');
    expect(await engineOfSession('sOld')).toBe('whatsapp-web.js');
    expect(await engineOfSession('unknown')).toBe('whatsapp-web.js');
    expect(await engineOfSession('')).toBe('whatsapp-web.js');
    expect(sessionOfPath('/sessions/a%2Fb/groups')).toBe('a/b');
    expect(sessionOfPath('/infra/engines')).toBe('');
  });

  it('says the Baileys gateway is not set up when this stack has none', async () => {
    delete process.env.OPENWA_BAILEYS_INTERNAL_URL;
    expect(() => baileysClient()).toThrow('The Baileys WhatsApp engine is not set up on this server.');
  });
});

describe('the same number on both engines', () => {
  it('keeps a Baileys companion of a linked number connected, and still refuses a twin on the same engine', async () => {
    await WaConnectionModel.create({ key: 'b1', session_id: 'sb', status: 'CONNECTING', engine: 'baileys' });
    gw.bySession.sb = { session: { status: 'ready', engineLoaded: true, phone: FIRST } };
    expect(await waAccounts.refresh('b1')).toMatchObject({ status: 'CONNECTED', phone: FIRST });
    await WaConnectionModel.create({ key: 'a2', session_id: 's2', status: 'CONNECTING' });
    gw.bySession.s2 = { session: { status: 'ready', engineLoaded: true, phone: FIRST } };
    expect(await waAccounts.refresh('a2')).toMatchObject({ status: 'ERROR', last_error: 'This WhatsApp number is already linked.' });
  });

  it('refuses a second Baileys link of a number already on Baileys', async () => {
    await linkBaileys('b1', SECOND, 'sb');
    await WaConnectionModel.create({ key: 'b2', session_id: 'sb2', status: 'CONNECTING', engine: 'baileys' });
    gw.bySession.sb2 = { session: { status: 'ready', engineLoaded: true, phone: SECOND } };
    expect(await waAccounts.refresh('b2')).toMatchObject({ status: 'ERROR', phone: null });
  });

  it('never reads, extracts or sends for the number through its companion', async () => {
    await linkBaileys('b1', FIRST, 'sb');
    await linkAccount('a2', SECOND, 's2');
    expect((await connectedAccounts()).map((account) => account.key)).toEqual(['default', 'a2']);
    expect((await senderFor('910000000000')).key).toBe('default');
    expect(withoutCompanions([{ phone: null }, { phone: null }, { phone: '1' }, { phone: '1' }])).toEqual([{ phone: null }, { phone: null }, { phone: '1' }]);
  });

  it('lists a club’s group choices once per number', async () => {
    await linkBaileys('b1', FIRST, 'sb');
    await WaGroupModel.create({ connection_key: 'default', group_jid: '1203630@g.us', name: 'Runners', accounts: [{ phone: FIRST, is_admin: true }] });
    const choices = await clubWaService.groupChoices();
    expect(choices.map((choice: { account_key: string }) => choice.account_key)).toEqual(['default']);
  });

  it('shows rows from before engines as whatsapp-web.js', async () => {
    await WaConnectionModel.collection.insertOne({ key: 'old', session_id: '', status: 'DISCONNECTED', phone: null });
    const rows = await Q.waAccounts(null, {}, manager);
    expect(rows.find((row: { id: string }) => row.id === 'old')?.engine).toBe('whatsapp-web.js');
  });
});

describe('creating a group', () => {
  const input = (account_key: string) => ({ account_key, name: 'Founders', phones: ['+91 98111 33333'] });

  it('creates it from a Baileys account, on the Baileys gateway', async () => {
    await linkBaileys('b1', SECOND, 'sb');
    gw.bySession.sb = { session: { status: 'ready', engineLoaded: true, phone: SECOND } };
    const created = await waGroups.create(input('b1'), by);
    expect(created.name).toBe('Founders');
    const call = onBaileys().find((c) => c.method === 'POST' && c.path.endsWith('/api/sessions/sb/groups'));
    expect(call?.body).toEqual({ name: 'Founders', participants: ['919811133333@c.us'] });
  });

  it('refuses a whatsapp-web.js account before WhatsApp is asked, naming the accounts that can', async () => {
    await linkBaileys('b1', SECOND, 'sb');
    await expect(waGroups.create(input('default'), by)).rejects.toMatchObject({
      message: `+${FIRST} runs whatsapp-web.js, which WhatsApp no longer lets create groups. Create it from +${SECOND} (account b1).`,
      extensions: { code: 'BAD_USER_INPUT', field: 'account_key' },
    });
    expect(gw.calls.filter((call) => call.method === 'POST')).toEqual([]);
  });

  it('says how to link a Baileys account when none is connected, rows from before engines included', async () => {
    await WaConnectionModel.collection.insertOne({ key: 'old', session_id: 'sOld', status: 'CONNECTED', phone: '919800000001' });
    await expect(waGroups.create(input('old'), by)).rejects.toThrow(
      '+919800000001 runs whatsapp-web.js, which WhatsApp no longer lets create groups. Link this number on the Baileys engine too (CRM › WhatsApp › Accounts › Add account › Baileys), then create the group from that account.'
    );
  });

  it('connects a Baileys account on its own gateway', async () => {
    await WaConnectionModel.create({ key: 'b1', session_id: '', status: 'DISCONNECTED', engine: 'baileys' });
    await whatsappService.connect({ account: 'b1', restart: true });
    expect(onBaileys().map((call) => `${call.method} ${call.path.replace(`${BAILEYS}/api`, '')}`)).toEqual([
      'GET /sessions',
      'POST /sessions',
      'POST /sessions/s2/stop',
      'POST /sessions/s2/start',
    ]);
  });
});
