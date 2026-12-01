import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { linkAccount, startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { connectedAccounts, pickAmong, primaryAccount, switchOffIdleQrs, WA_ACCOUNT_LIMIT, waAccounts } from '../../whatsapp.accounts';
import { gatewayClient, loadGateway, openGatewayKey } from '../../whatsapp.gateway';
import { WaConnectionModel, WaContactModel } from '../../whatsapp.model';
import { WaBroadcastModel, WaGatewayLogModel, WaSafetyModel } from '../../whatsapp.model.ops';
import { waLeadsResolvers } from '../../whatsapp.resolver';
import { whatsappService } from '../../whatsapp.service';
import * as socialTokens from '@modules/crm/marketing/social/social.tokens';

/** Several WhatsApp accounts on one gateway: linking, logging out, and which one is used. */
// The first test waits for every index to be built.
jest.setTimeout(30_000);
let gw: FakeGateway;
const FIRST = '918791234693';
const SECOND = '919811112222';
const me = { id: new Types.ObjectId().toString(), name: 'Agent' };
const badInput = { extensions: { code: 'BAD_USER_INPUT' } };
const manager = makeContext({ id: new Types.ObjectId().toString(), roles: ['CRM_MANAGER'], email: 'agent@example.com' });
const member = makeContext({ id: new Types.ObjectId().toString(), roles: ['USER'] });

type Resolver = (p: unknown, a: any, ctx: any) => Promise<any>;
const Q = waLeadsResolvers.Query as unknown as Record<string, Resolver>;
const M = waLeadsResolvers.Mutation as unknown as Record<string, Resolver>;

const called = (method: string, part: string) => gw.calls.filter((call) => call.method === method && call.path.endsWith(part));

beforeEach(async () => {
  gw = await startFakeGateway();
});
afterEach(() => {
  stopFakeGateway();
  jest.restoreAllMocks();
});

describe('who may use the accounts', () => {
  const names = ['waAccounts', 'waConnection', 'waStatus', 'waQr'].map((n) => [n, Q[n]] as const);
  const changes = ['waAddAccount', 'waConnect', 'waPairingCode', 'waDisconnect', 'waLogout', 'waCancelLinking'].map((n) => [n, M[n]] as const);

  it.each([...names, ...changes])('%s refuses a member before the gateway is asked anything', async (_name, resolver) => {
    await expect(resolver(null, { phone: SECOND, account_id: 'default' }, member)).rejects.toThrow('Access Denied');
    expect(gw.calls).toHaveLength(0);
  });
});

describe('the gateway', () => {
  it('seals a key that was stored in the clear, and keeps using it', async () => {
    expect((await loadGateway()).apiKey).toBe('k');
    const stored = (await WaConnectionModel.findOne({ key: 'default' }).lean())?.api_key ?? '';
    expect(stored).toMatch(/^enc:/);
    expect(openGatewayKey(stored)).toBe('k');
  });

  it('falls back to the master key when a stored key was sealed elsewhere', async () => {
    jest.spyOn(socialTokens, 'openToken').mockImplementation(() => {
      throw new Error('sealed with another key');
    });
    expect((await loadGateway()).apiKey).toBe('');
  });

  it('works before any account row exists', async () => {
    await WaConnectionModel.deleteMany({});
    expect(await loadGateway()).toEqual({ baseUrl: '', apiKey: '' });
  });

  it('says the server is not set up when there is no address or key', async () => {
    await WaConnectionModel.updateOne({ key: 'default' }, { $set: { base_url: '', api_key: '' } });
    const client = await gatewayClient();
    await expect(client.listSessions()).rejects.toThrow('The WhatsApp gateway is not set up on this server.');
  });
});

describe('listing accounts', () => {
  it('puts the first account first, whenever the others were added', async () => {
    await WaConnectionModel.deleteMany({});
    await linkAccount('a1', SECOND, 's2');
    const rows = await waAccounts.list();
    expect(rows.map((row) => [row.key, row.phone])).toEqual([['default', null], ['a1', SECOND]]);
  });

  it('asks the gateway about each account when asked to', async () => {
    await linkAccount('a1', SECOND, 's2');
    gw.bySession.s2 = { session: { status: 'ready', engineLoaded: true, phone: SECOND, pushName: 'Meera' } };
    const rows = await Q.waAccounts(null, { refresh: true }, manager);
    expect(rows).toMatchObject([
      { id: 'default', phone: FIRST, name: null, is_linked: true, status: 'CONNECTED' },
      { id: 'a1', phone: SECOND, name: 'Meera', is_linked: true, status: 'CONNECTED' },
    ]);
    expect(called('GET', '/sessions/s1')).toHaveLength(1);
    expect(called('GET', '/sessions/s2')).toHaveLength(1);
  });

  it('asks the gateway nothing for a plain list, nor about an account that was never started', async () => {
    await WaConnectionModel.create({ key: 'a1', session_id: '' });
    expect(await Q.waAccounts(null, {}, manager)).toHaveLength(2);
    expect(gw.calls).toHaveLength(0);
    expect(await Q.waStatus(null, { account_id: 'a1' }, manager)).toMatchObject({ id: 'a1', status: 'DISCONNECTED', is_linked: false, phone: null });
    expect(await Q.waQr(null, { account_id: 'a1' }, manager)).toEqual({ qr_code: null, status: 'DISCONNECTED' });
    expect(gw.calls).toHaveLength(0);
  });

  it('reads and connects the first account when none is named, as older builds ask', async () => {
    expect(await Q.waConnection(null, {}, manager)).toMatchObject({ id: 'default', phone: FIRST, status: 'CONNECTED', base_url: 'https://wa.test' });
    expect(await M.waConnect(null, {}, manager)).toMatchObject({ id: 'default', status: 'CONNECTING' });
    expect(await M.waConnect(null, { restart: true, account_id: 'default' }, manager)).toMatchObject({ id: 'default' });
    expect(called('POST', '/sessions/s1/stop')).toHaveLength(1);
  });

  it('refuses an account that is gone', async () => {
    await expect(Q.waStatus(null, { account_id: 'gone' }, manager)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('never hands out the gateway key', async () => {
    process.env.OPENWA_API_MASTER_KEY = 'master-0123456789abcdef0123456789abcdef';
    jest.spyOn(whatsappService, 'generateApiKey').mockResolvedValue({ api_key: 'owa_secret', connection: await whatsappService.getConnection() });
    const answer = await M.waGenerateApiKey(null, {}, manager);
    delete process.env.OPENWA_API_MASTER_KEY;
    expect(JSON.stringify(answer)).not.toContain('owa_secret');
    expect(answer).toMatchObject({ api_key: '********', connection: { has_api_key: true } });
  });
});

describe('linking one more account', () => {
  it('starts a session of its own and says who did it', async () => {
    const added = await M.waAddAccount(null, {}, manager);
    expect(added).toMatchObject({ status: 'CONNECTING', is_linked: false, phone: null });
    expect(added.id).not.toBe('default');
    expect(gw.sessionList.at(-1)).toEqual({ id: 's2', name: `duncit-crm-${added.id}` });
    expect(called('POST', '/sessions/s2/start')).toHaveLength(1);
    expect(await WaGatewayLogModel.findOne({ code: 'ACCOUNT_ADDED' }).lean()).toMatchObject({
      level: 'INFO',
      resolved_by_name: 'agent@example.com',
      resolved_at: expect.any(Date),
    });
  });

  it('uses a free place again, restarting one whose last try failed', async () => {
    await WaConnectionModel.updateOne({ key: 'default' }, { $set: { phone: null, connected_at: null, status: 'ERROR' } });
    const conn = await waAccounts.add(me);
    expect(conn.key).toBe('default');
    expect(called('POST', '/sessions/s1/stop')).toHaveLength(1);
    expect(await WaConnectionModel.countDocuments()).toBe(1);
  });

  it('stops at the most accounts one gateway carries', async () => {
    await Promise.all(Array.from({ length: WA_ACCOUNT_LIMIT - 1 }, (_, i) => linkAccount(`a${i}`, `91981111000${i}`, `x${i}`)));
    await expect(waAccounts.add(me)).rejects.toMatchObject({ ...badInput, message: expect.stringContaining('Log one out first') });
    expect(gw.calls).toHaveLength(0);
  });

  it('shows the profile name and number once the phone scanned it', async () => {
    const added = await waAccounts.add(me);
    gw.bySession.s2 = { session: { status: 'qr_ready', engineLoaded: true } };
    expect(await waAccounts.refresh(added.key)).toMatchObject({ status: 'CONNECTING', phone: null });
    gw.bySession.s2 = { session: { status: 'ready', engineLoaded: true, phone: SECOND, pushName: 'Meera' } };
    expect(await waAccounts.refresh(added.key)).toMatchObject({ status: 'CONNECTED', phone: SECOND, push_name: 'Meera', connected_at: expect.any(Date) });
  });

  it('undoes linking a number that is linked already', async () => {
    const added = await waAccounts.add(me);
    gw.bySession.s2 = { session: { status: 'ready', engineLoaded: true, phone: FIRST } };
    const conn = await waAccounts.refresh(added.key);
    expect(conn).toMatchObject({ status: 'ERROR', phone: null, session_id: '', last_error: 'This WhatsApp number is already linked.' });
    expect(called('POST', '/sessions/s2/logout')).toHaveLength(1);
    expect(called('POST', '/sessions/s1/logout')).toHaveLength(0);
    expect(await whatsappService.getConnection()).toMatchObject({ status: 'CONNECTED', phone: FIRST });
  });

  it('forgets a number whose session asks for a QR again', async () => {
    gw.session = { status: 'qr_ready', engineLoaded: true, phone: null };
    expect(await waAccounts.refresh()).toMatchObject({ status: 'CONNECTING', phone: null, connected_at: null, push_name: '' });
  });
});

describe('linking with a code', () => {
  it('gives the code of the number, digits only', async () => {
    await WaConnectionModel.updateOne({ key: 'default' }, { $set: { phone: null } });
    expect(await M.waPairingCode(null, { phone: '+91 98111 12222' }, manager)).toBe('ABCD1234');
    expect(called('POST', '/sessions/s1/pairing-code')[0].body).toEqual({ phoneNumber: SECOND });
  });

  it.each([
    ['12', 'Enter a valid phone number'],
    [FIRST, 'This WhatsApp number is already linked.'],
  ])('refuses %s without asking WhatsApp', async (phone, message) => {
    await expect(waAccounts.pairingCode('default', phone)).rejects.toMatchObject({ ...badInput, message: expect.stringContaining(message) });
    expect(gw.calls).toHaveLength(0);
  });

  it('needs the link to be started first', async () => {
    await WaConnectionModel.create({ key: 'a1', session_id: '' });
    await expect(waAccounts.pairingCode('a1', SECOND)).rejects.toMatchObject({ ...badInput, message: expect.stringContaining('Start linking') });
  });

  it('says to scan the QR when WhatsApp gives no code', async () => {
    gw.pairingCode = null;
    await expect(waAccounts.pairingCode('default', SECOND)).rejects.toThrow('WhatsApp did not give a code. Scan the QR instead.');
  });

  it('passes on why the gateway refused', async () => {
    gw.refusing['/pairing-code'] = { status: 409, message: 'The session is still starting' };
    await expect(waAccounts.pairingCode('default', SECOND)).rejects.toThrow('The session is still starting');
  });
});

describe('logging an account out', () => {
  it('unlinks the number, keeps what was extracted, and leaves the first place free', async () => {
    await WaContactModel.create({ connection_key: 'default', contact_jid: 'x@c.us', phone: '919800000001', accounts: [{ phone: FIRST }] });
    expect(await M.waLogout(null, {}, manager)).toMatchObject({ id: 'default', status: 'DISCONNECTED', phone: null, is_linked: false, name: null });
    expect(called('POST', '/sessions/s1/logout')).toHaveLength(1);
    expect(called('DELETE', '/sessions/s1')).toHaveLength(1);
    expect(await WaContactModel.countDocuments()).toBe(1);
    expect(await whatsappService.getConnection()).toMatchObject({ session_id: '', connected_at: null, base_url: 'https://wa.test' });
    expect(await WaGatewayLogModel.findOne({ code: 'ACCOUNT_LOGGED_OUT' }).lean()).toMatchObject({ detail: `+${FIRST}` });
  });

  it('removes a further account with its counters, and pauses what it was sending', async () => {
    await linkAccount('a1', SECOND, 's2');
    await WaSafetyModel.create({ connection_key: 'a1' });
    const sending = await WaBroadcastModel.create({ name: 'Run', status: 'RUNNING', account_key: 'a1', text: 'Hi' });
    const other = await WaBroadcastModel.create({ name: 'Other', status: 'RUNNING', account_key: 'default', text: 'Hi' });
    await waAccounts.logout('a1', me);
    expect(await WaConnectionModel.countDocuments({ key: 'a1' })).toBe(0);
    expect(await WaSafetyModel.countDocuments({ connection_key: 'a1' })).toBe(0);
    expect(await WaBroadcastModel.findById(sending._id).lean()).toMatchObject({ status: 'PAUSED', pause_reason: 'NOT_CONNECTED' });
    expect(await WaBroadcastModel.findById(other._id).lean()).toMatchObject({ status: 'RUNNING' });
  });

  it('deletes the session when it was not running, so there is nothing to unlink through', async () => {
    gw.refusing['/logout'] = { status: 400, message: 'Session is not started' };
    expect(await waAccounts.logout('default', me)).toMatchObject({ status: 'DISCONNECTED', phone: null });
    expect(called('DELETE', '/sessions/s1')).toHaveLength(1);
  });

  it('accepts a session the gateway no longer knows', async () => {
    gw.refusing['/sessions/s1'] = { status: 404, message: 'Session not found' };
    expect(await waAccounts.logout('default', me)).toMatchObject({ phone: null });
  });

  it('keeps the account when the gateway does not answer', async () => {
    gw.refusing['/sessions/s1'] = { status: 503, message: 'down' };
    await expect(waAccounts.logout('default', me)).rejects.toThrow('the account is still linked');
    expect(await whatsappService.getConnection()).toMatchObject({ phone: FIRST, status: 'CONNECTED' });
    expect(await WaGatewayLogModel.countDocuments({ code: 'ACCOUNT_LOGGED_OUT' })).toBe(0);
  });

  it('logs out an account that never got a session without calling the gateway', async () => {
    await WaConnectionModel.create({ key: 'a1', session_id: '', phone: SECOND });
    await waAccounts.logout('a1', me);
    expect(gw.calls).toHaveLength(0);
    expect(await WaGatewayLogModel.findOne({ code: 'ACCOUNT_LOGGED_OUT' }).lean()).toMatchObject({ detail: `+${SECOND}` });
  });
});

describe('giving up on a link', () => {
  it('removes a place nobody scanned', async () => {
    const added = await waAccounts.add(me);
    expect(await M.waCancelLinking(null, { account_id: added.key }, manager)).toBe(true);
    expect(await WaConnectionModel.countDocuments()).toBe(1);
  });

  it('refuses for a linked account', async () => {
    await expect(waAccounts.cancelLinking('default')).rejects.toMatchObject(badInput);
    expect(await whatsappService.getConnection()).toMatchObject({ phone: FIRST });
  });

  it('disconnects one account only, keeping its number', async () => {
    await linkAccount('a1', SECOND, 's2');
    expect(await M.waDisconnect(null, { account_id: 'a1' }, manager)).toMatchObject({ id: 'a1', status: 'DISCONNECTED', is_linked: true, phone: SECOND });
    expect(called('POST', '/sessions/s2/stop')).toHaveLength(1);
    expect(called('POST', '/sessions/s1/stop')).toHaveLength(0);
  });
});

describe('a QR nobody looks at', () => {
  const idle = (extra: Record<string, unknown> = {}) =>
    WaConnectionModel.create({ key: 'a1', session_id: 's2', status: 'CONNECTING', qr_seen_at: new Date(Date.now() - 11 * 60_000), ...extra });

  it('is switched off', async () => {
    gw.bySession.s2 = { session: { status: 'qr_ready', engineLoaded: true } };
    await idle();
    expect(await switchOffIdleQrs()).toBe(1);
    expect(await WaConnectionModel.countDocuments({ key: 'a1' })).toBe(0);
    expect(called('DELETE', '/sessions/s2')).toHaveLength(1);
  });

  it('stays while somebody looks at it', async () => {
    await idle();
    await whatsappService.qr('a1');
    expect(await switchOffIdleQrs()).toBe(0);
    expect(await WaConnectionModel.countDocuments({ key: 'a1' })).toBe(1);
  });

  it('stays when a phone scanned it meanwhile', async () => {
    gw.bySession.s2 = { session: { status: 'ready', engineLoaded: true, phone: SECOND } };
    await idle();
    expect(await switchOffIdleQrs()).toBe(0);
    expect(await WaConnectionModel.findOne({ key: 'a1' }).lean()).toMatchObject({ phone: SECOND, status: 'CONNECTED' });
  });

  it('is switched off too when a number linked before has to be linked again', async () => {
    gw.bySession.s2 = { session: { status: 'qr_ready', engineLoaded: true } };
    await idle({ phone: SECOND });
    expect(await switchOffIdleQrs()).toBe(1);
    expect(await WaConnectionModel.countDocuments({ key: 'a1' })).toBe(0);
  });

  it('leaves alone a linked number that is only starting slowly', async () => {
    gw.bySession.s2 = { session: { status: 'initializing', engineLoaded: true } };
    await idle({ phone: SECOND });
    expect(await switchOffIdleQrs()).toBe(0);
    expect(await WaConnectionModel.findOne({ key: 'a1' }).lean()).toMatchObject({ phone: SECOND });
  });

  it('is tried again later when the gateway does not answer', async () => {
    gw.bySession.s2 = { session: { status: 'qr_ready', engineLoaded: true } };
    gw.refusing['/sessions/s2'] = { status: 503, message: 'down' };
    await idle();
    expect(await switchOffIdleQrs()).toBe(0);
    expect(await WaConnectionModel.countDocuments({ key: 'a1' })).toBe(1);
  });
});

describe('which account is used', () => {
  it('prefers the first connected one, and the first account when none is', async () => {
    await linkAccount('a1', SECOND, 's2');
    expect((await primaryAccount()).key).toBe('default');
    await WaConnectionModel.updateOne({ key: 'default' }, { $set: { status: 'DISCONNECTED' } });
    expect((await primaryAccount()).key).toBe('a1');
    await WaConnectionModel.updateOne({ key: 'a1' }, { $set: { status: 'ERROR' } });
    expect((await primaryAccount()).key).toBe('default');
  });

  it('picks the one with a wanted number, else the first', async () => {
    await linkAccount('a1', SECOND, 's2');
    const connected = await connectedAccounts();
    expect(pickAmong(connected, [SECOND])?.key).toBe('a1');
    expect(pickAmong(connected, ['910000000000'])?.key).toBe('default');
    expect(pickAmong([], [SECOND])).toBeUndefined();
  });
});
