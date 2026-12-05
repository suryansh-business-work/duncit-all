import * as gateway from '@modules/crm/whatsapp/whatsapp.gateway';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import type { AuthUser } from '@context';
import { OpenWaAuditModel } from '../../openwa.model';
import { runCapability, type RunRequest } from '../../openwa.runner';
import { getOpenWaSettings, type OpenWaSettings } from '../../openwa.settings';
import type { OpenWaEvidence } from '../../openwa.envelope';
import { linkOpenWaAccount, startFakeOpenWa, stopFakeOpenWa, type FakeOpenWa } from '../fakeOpenWa';

/** One registry capability run for a person: checked, sent, answered as evidence, and audited — every time. */
const USER: AuthUser = { id: 'u1', email: 'asha@duncit.com', roles: ['TECH_MANAGER'] };
const PERSON = '919811112222';
const PERSON_JID = `${PERSON}@c.us`;
let fake: FakeOpenWa;
let defaults: OpenWaSettings;

const run = (over: Omit<Partial<RunRequest>, 'settings'> & { settings?: Partial<OpenWaSettings> } = {}) =>
  runCapability({
    capability: 'SessionController_findAll',
    input: {},
    mode: 'READ',
    user: USER,
    userName: 'asha@duncit.com',
    via: 'PORTAL',
    reason: 'Checking the gateway',
    ...over,
    settings: { ...defaults, ...over.settings },
  });
const send = (input: Record<string, unknown> = { chatId: PERSON, text: 'Hi' }, over: Omit<Partial<RunRequest>, 'settings'> & { settings?: Partial<OpenWaSettings> } = {}) =>
  run({ capability: 'MessageController_sendText', mode: 'WRITE', input, ...over });

/** The audit row the evidence quotes. */
async function auditOf(evidence: OpenWaEvidence) {
  const quoted = evidence.evidence_ids.filter((id) => id.startsWith('audit:'));
  expect(quoted).toHaveLength(1);
  return OpenWaAuditModel.findById(quoted[0].slice('audit:'.length)).lean();
}
const writes = (count: number, at: Date, over: Record<string, unknown> = {}) =>
  OpenWaAuditModel.insertMany(
    Array.from({ length: count }, () => ({ at, user_id: USER.id, op: 'MessageController_react', access: 'WRITE', outcome: 'OK', account_id: 'default', ...over }))
  );

beforeEach(async () => {
  fake = startFakeOpenWa();
  defaults = await getOpenWaSettings();
});
afterEach(() => {
  stopFakeOpenWa();
  jest.restoreAllMocks();
});

describe('capabilities that do not run', () => {
  it('refuses a name that is not a runnable capability, audited under that name (cut short)', async () => {
    const name = `curl_${'x'.repeat(200)}`;
    const evidence = await run({ capability: name });
    expect(evidence).toMatchObject({ status: 'ERROR', source: 'DUNCIT_REGISTRY', error: { code: 'UNKNOWN_CAPABILITY' } });
    expect(await auditOf(evidence)).toMatchObject({ op: name.slice(0, 120), tool: null, access: 'READ', outcome: 'REFUSED', code: 'UNKNOWN_CAPABILITY', is_send: false });
    expect((await auditOf(await run({ capability: 'nope', mode: 'WRITE' })))?.access).toBe('WRITE');
    expect(fake.calls).toEqual([]);
  });

  it('runs a read only as a read and a write only as a write', async () => {
    const asRead = await run({ capability: 'MessageController_sendText', input: { chatId: PERSON, text: 'Hi' } });
    expect(asRead.error).toMatchObject({ code: 'INVALID_INPUT', message: 'MessageController_sendText is a WRITE capability; run it with openwaWrite.' });
    const asWrite = await run({ capability: 'openwa_session_find_all', mode: 'WRITE' });
    expect(asWrite.error?.message).toBe('SessionController_findAll is a READ capability; run it with openwaRead.');
    expect(fake.calls).toEqual([]);
  });

  it('refuses a capability switched off in the settings', async () => {
    const evidence = await run({ capability: 'StatusController_sendTextStatus', mode: 'WRITE', input: { text: 'Hello all' }, settings: { disabled_capabilities: ['StatusController_sendTextStatus'] } });
    expect(evidence).toMatchObject({ error: { code: 'CAPABILITY_DISABLED' }, capability: { op: 'StatusController_sendTextStatus' } });
    expect(await auditOf(evidence)).toMatchObject({ outcome: 'REFUSED', tool: 'openwa_status_send_text_status', access: 'WRITE' });
  });

  it('refuses invalid input with every field’s problem, before any account is looked up', async () => {
    const evidence = await send({ chatId: 'nobody', extra: true });
    expect(evidence.error?.code).toBe('INVALID_INPUT');
    expect(evidence.error?.message).toMatch(/chatId: Name the chat/);
    expect(evidence.error?.message).toMatch(/text:/);
    expect(await auditOf(evidence)).toMatchObject({ outcome: 'REFUSED', input_summary: '{"chatId":"nobody","extra":true}' });
  });
});

describe('the account a capability runs on', () => {
  it('uses the account named, refusing one that does not exist or is closed to OpenWA', async () => {
    await linkOpenWaAccount();
    await linkOpenWaAccount({ key: 'second', session_id: 's2', phone: '919800000002' });
    expect((await run({ capability: 'SessionController_findOne', input: { account_id: 'ghost' } })).error).toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
    const blocked = await run({ capability: 'SessionController_findOne', input: { account_id: 'second' }, settings: { blocked_accounts: ['second'] } });
    expect(blocked.error).toMatchObject({ code: 'ACCOUNT_BLOCKED', message: 'Account second is closed to OpenWA tools (Tech › OpenWA › Settings).' });
    const named = await run({ capability: 'SessionController_findOne', input: { account_id: 'second' } });
    expect(named).toMatchObject({ status: 'OK', scope: { account_id: 'second', account_phone: '919800000002' } });
    expect(fake.callsTo('GET', '/sessions/').at(-1)?.path).toBe('/sessions/s2');
  });

  it('takes the first connected open account when none is named, else the first open one', async () => {
    await linkOpenWaAccount({ status: 'DISCONNECTED' });
    await linkOpenWaAccount({ key: 'second', session_id: 's2', phone: '919800000002' });
    expect((await run({ capability: 'SessionController_findOne' })).scope.account_id).toBe('second');
    await linkOpenWaAccount({ key: 'third', session_id: 's3', status: 'DISCONNECTED' });
    expect((await run({ capability: 'SessionController_findOne', settings: { blocked_accounts: ['second'] } })).scope.account_id).toBe('default');
  });

  it('refuses when no account is linked or every one is closed', async () => {
    await linkOpenWaAccount();
    const evidence = await run({ capability: 'SessionController_findOne', settings: { blocked_accounts: ['default'] } });
    expect(evidence.error).toMatchObject({ code: 'ACCOUNT_NOT_FOUND', message: expect.stringContaining('No WhatsApp account is linked') });
  });

  it('refuses a write on an account that is not connected, naming its state', async () => {
    await linkOpenWaAccount({ status: 'DISCONNECTED' });
    const evidence = await send();
    expect(evidence).toMatchObject({ error: { code: 'NOT_CONNECTED', message: 'Account default is DISCONNECTED; connect it in CRM › WhatsApp first.' } });
    expect(evidence.scope).toEqual({ account_id: 'default', account_phone: '918791234693', chat_id: PERSON_JID, chat_kind: 'PERSON' });
    expect(fake.callsTo('POST', '/messages/')).toEqual([]);
  });

  it('reads on a disconnected account (the gateway answers what it holds)', async () => {
    await linkOpenWaAccount({ status: 'DISCONNECTED' });
    expect((await run({ capability: 'SessionController_findOne' })).status).toBe('OK');
  });
});

describe('the session as a filter', () => {
  beforeEach(() => linkOpenWaAccount());

  it('reads every account when none is named, and only the named one’s session when one is', async () => {
    await run({ capability: 'AuditController_findAll', input: { limit: 5 } });
    await run({ capability: 'AuditController_findAll', input: { limit: 5, account_id: 'default' } });
    expect(fake.callsTo('GET', '/audit').map((call) => call.query)).toEqual([{ limit: '5' }, { limit: '5', sessionId: 's1' }]);
  });

  it('puts the named account’s session in the body of a capability that filters there', async () => {
    await run({ capability: 'WebhooksListController_redriveDeliveryFailures', mode: 'WRITE', input: { account_id: 'default', limit: 10 } });
    expect(fake.callsTo('POST', '/webhooks/delivery-failures/redrive')[0].body).toEqual({ limit: 10, sessionId: 's1' });
  });

  it('runs a capability with no session at all without looking for an account', async () => {
    const evidence = await run({ capability: 'HealthController_check' });
    expect(evidence.scope.account_id).toBeNull();
    expect(fake.callsTo('GET', '/health')).toHaveLength(1);
  });
});

describe('chats a capability may not touch', () => {
  beforeEach(() => linkOpenWaAccount());

  it('refuses a blocked chat for reads and writes alike', async () => {
    const settings = { blocked_chats: ['120363@g.us'] };
    const read = await run({ capability: 'GroupController_findOne', input: { groupId: '120363@g.us' }, settings });
    expect(read).toMatchObject({ error: { code: 'CHAT_NOT_ALLOWED', message: '120363@g.us is closed to OpenWA tools (Tech › OpenWA › Settings).' } });
    expect(await auditOf(read)).toMatchObject({ outcome: 'REFUSED', chat_id: '120363@g.us' });
  });

  it('needs a group or channel on the allowlist for a write when the settings say so, but not for a read or a person', async () => {
    const settings = { group_writes_need_allowlist: true, allowed_write_chats: ['999@g.us'] };
    const refused = await send({ chatId: '120363@g.us', text: 'Hi all' }, { settings });
    expect(refused.error?.message).toBe('120363@g.us is not on the list of groups and channels OpenWA may change (Tech › OpenWA › Settings).');
    expect((await send({ chatId: '999@g.us', text: 'Hi all' }, { settings })).status).toBe('OK');
    expect((await send({ chatId: PERSON, text: 'Hi' }, { settings })).status).toBe('OK');
    expect((await run({ capability: 'GroupController_findOne', input: { groupId: '120363@g.us' }, settings })).status).toBe('OK');
  });
});

describe('consent', () => {
  beforeEach(() => linkOpenWaAccount());
  const lead = (extra: Record<string, unknown>) => WaUserLeadModel.create({ connection_key: 'default', phone: PERSON, name: 'Asha', ...extra });

  it('refuses a send to a privacy id, since its consent cannot be checked', async () => {
    const evidence = await send({ chatId: '98765@lid', text: 'Hi' });
    expect(evidence.error).toMatchObject({ code: 'CONSENT_REQUIRED', message: expect.stringContaining('openwa_contact_resolve_phone') });
  });

  it('refuses a person flagged do-not-contact', async () => {
    await lead({ do_not_campaign: true });
    expect((await send()).error).toMatchObject({ code: 'CONSENT_REQUIRED', message: 'This person is flagged do-not-contact in the CRM.' });
  });

  it('refuses a person who opted out until they write again', async () => {
    await lead({ opted_out_at: new Date('2026-11-01T00:00:00Z') });
    expect((await send()).error?.message).toBe('This person asked not to get messages. You can write again after they message you.');
    await WaUserLeadModel.updateOne({ phone: PERSON }, { $set: { last_received_at: new Date('2026-10-01T00:00:00Z') } });
    expect((await send()).error?.code).toBe('CONSENT_REQUIRED');
    await WaUserLeadModel.updateOne({ phone: PERSON }, { $set: { last_received_at: new Date('2026-11-02T00:00:00Z') } });
    expect((await send()).status).toBe('OK');
  });

  it('checks the forward target, and not a group, a status or a change that sends nothing', async () => {
    await lead({ do_not_campaign: true });
    const forward = await run({ capability: 'MessageController_forward', mode: 'WRITE', input: { fromChatId: '120363@g.us', toChatId: PERSON, messageId: 'm1' } });
    expect(forward.error?.code).toBe('CONSENT_REQUIRED');
    expect((await send({ chatId: '120363@g.us', text: 'Hi all' })).status).toBe('OK');
    expect((await run({ capability: 'StatusController_sendTextStatus', mode: 'WRITE', input: { text: 'Hello' }, settings: { disabled_capabilities: [] } })).status).toBe('OK');
    expect((await run({ capability: 'MessageController_react', mode: 'WRITE', input: { chatId: PERSON, messageId: 'm1', emoji: 'x' } })).status).toBe('OK');
  });
});

describe('pace', () => {
  beforeEach(() => linkOpenWaAccount());

  it('refuses a person’s write past the per-minute limit; refused writes do not count', async () => {
    await writes(2, new Date());
    await writes(5, new Date(), { outcome: 'REFUSED' });
    const evidence = await send(undefined, { settings: { writes_per_minute: 2 } });
    expect(evidence.error).toMatchObject({ code: 'RATE_LIMITED', message: 'At most 2 changes a minute; wait a moment.' });
    expect(await auditOf(evidence)).toMatchObject({ outcome: 'REFUSED', code: 'RATE_LIMITED' });
  });

  it('refuses past the per-hour limit', async () => {
    await writes(3, new Date(Date.now() - 30 * 60_000));
    expect((await send(undefined, { settings: { writes_per_hour: 3 } })).error?.message).toBe('At most 3 changes an hour; try later.');
  });

  it('refuses a send past the account’s daily sends, but not another kind of change', async () => {
    await writes(2, new Date(Date.now() - 3 * 3_600_000), { is_send: true, user_id: 'someone-else' });
    const evidence = await send(undefined, { settings: { sends_per_day_per_account: 2 } });
    expect(evidence.error?.message).toBe('This account sent 2 messages through OpenWA in the last 24 hours, the limit set in Tech › OpenWA › Settings.');
    const react = await run({ capability: 'MessageController_react', mode: 'WRITE', input: { chatId: PERSON, messageId: 'm1', emoji: 'x' }, settings: { sends_per_day_per_account: 2 } });
    expect(react.status).toBe('OK');
  });

  it('never paces a read', async () => {
    await writes(50, new Date());
    expect((await run({ settings: { writes_per_minute: 1 } })).status).toBe('OK');
  });
});

describe('the engine', () => {
  beforeEach(() => linkOpenWaAccount());

  it('refuses a whatsapp-web.js capability on Baileys without calling it', async () => {
    fake.on('GET', '/infra/engines/current', { json: { engineType: 'baileys' } });
    const evidence = await run({ capability: 'ChannelController_findAll' });
    expect(evidence).toMatchObject({
      verification: 'UNSUPPORTED',
      error: { code: 'ENGINE_UNSUPPORTED', message: 'Only the whatsapp-web.js engine can do this; account default runs baileys. No connected account runs whatsapp-web.js: link one in CRM › WhatsApp › Accounts › Add account (the same number can be linked on both engines).' },
      capability: { engine: 'baileys', supported: false },
    });
    expect(fake.callsTo('GET', '/channels')).toEqual([]);
    expect(await auditOf(evidence)).toMatchObject({ outcome: 'FAILED', verification: 'UNSUPPORTED' });
  });

  it('refuses a Baileys capability on whatsapp-web.js', async () => {
    fake.on('GET', '/infra/engines/current', { json: { engineType: 'whatsapp-web.js' } });
    expect((await run({ capability: 'CatalogController_getCatalog' })).error?.message).toBe('Only the Baileys engine can do this; account default runs whatsapp-web.js. No connected account runs Baileys: link one in CRM › WhatsApp › Accounts › Add account (the same number can be linked on both engines).');
  });

  it('names the connected accounts whose engine can, and runs on one when none is named', async () => {
    fake.on('GET', '/infra/engines/current', { json: { engineType: 'whatsapp-web.js' } });
    await linkOpenWaAccount({ key: 'b1', session_id: 's2', phone: '918791234694', engine: 'baileys' });
    expect((await run({ capability: 'CatalogController_getCatalog', input: { account_id: 'default' } })).error?.message).toBe(
      'Only the Baileys engine can do this; account default runs whatsapp-web.js. Run it with account_id of +918791234694 (account b1).'
    );
    const routed = jest.spyOn(gateway, 'gatewayClient').mockRejectedValueOnce(new Error('The Baileys gateway is not set up.'));
    const evidence = await run({ capability: 'CatalogController_getCatalog' });
    expect(routed).toHaveBeenCalledWith('baileys');
    expect(evidence).toMatchObject({ error: { code: 'GATEWAY_UNREACHABLE', message: 'The Baileys gateway is not set up.' }, scope: { account_id: 'b1' } });
  });

  it('marks a capability supported on its engine, and unknown when the gateway does not say', async () => {
    fake.on('GET', '/infra/engines/current', { json: { engineType: 'whatsapp-web.js' } });
    expect((await run({ capability: 'ChannelController_findAll' })).capability).toMatchObject({ engine: 'whatsapp-web.js', supported: true });
  });

  it('calls a Baileys account on the Baileys gateway, and refuses there what only whatsapp-web.js can do', async () => {
    process.env.OPENWA_BAILEYS_INTERNAL_URL = 'http://baileys.test';
    process.env.OPENWA_API_MASTER_KEY = 'a-master-key-long-enough-for-the-gateway-0123456789';
    try {
      await linkOpenWaAccount({ key: 'b1', session_id: 's2', phone: '918791234694', engine: 'baileys' });
      const refused = await run({ capability: 'ChannelController_findAll', input: { account_id: 'b1' } });
      expect(refused).toMatchObject({
        error: { code: 'ENGINE_UNSUPPORTED', message: 'Only the whatsapp-web.js engine can do this; account b1 runs baileys. Run it with account_id of +918791234693 (account default).' },
        capability: { engine: 'baileys', supported: false },
        scope: { account_id: 'b1' },
      });
      expect(fake.calls).toEqual([]);
      fake.on('GET', '/sessions/s2/catalog', { json: { products: [] } });
      expect((await run({ capability: 'CatalogController_getCatalog', input: { account_id: 'b1' } })).status).toBe('OK');
      expect(fake.calls.map((call) => [call.origin, call.path])).toEqual([['http://baileys.test', '/sessions/s2/catalog']]);
    } finally {
      delete process.env.OPENWA_BAILEYS_INTERNAL_URL;
      delete process.env.OPENWA_API_MASTER_KEY;
    }
  });

  it('tries the capability when the engine is not known', async () => {
    expect((await run({ capability: 'ChannelController_findAll' })).capability).toMatchObject({ engine: null, supported: null });
    expect(fake.callsTo('GET', '/channels')).toHaveLength(1);
  });
});

describe('the gateway’s answer', () => {
  beforeEach(() => linkOpenWaAccount());

  it('sends a message: the gateway call, the evidence and the audit row', async () => {
    fake.on('POST', '/sessions/s1/messages/send-text', { status: 201, json: { messageId: 'true_out_1', timestamp: 1_790_000_000 } });
    const evidence = await send({ chatId: '+91 98111 12222', text: 'Hi Asha' }, { via: 'MCP', reason: `r${'e'.repeat(600)}` });
    expect(fake.callsTo('POST', '/messages/send-text')[0]).toMatchObject({ body: { chatId: PERSON_JID, text: 'Hi Asha' }, key: 'k' });
    expect(evidence).toMatchObject({
      status: 'OK',
      verification: 'VERIFIED',
      live: true,
      scope: { account_id: 'default', chat_id: PERSON_JID, chat_kind: 'PERSON' },
      capability: { op: 'MessageController_sendText', tool: 'openwa_message_send_text' },
      data: { messageId: 'true_out_1', timestamp: 1_790_000_000 },
    });
    expect(evidence.evidence_ids[0]).toBe('true_out_1');
    const row = await auditOf(evidence);
    expect(row).toMatchObject({
      user_id: 'u1',
      user_name: 'asha@duncit.com',
      via: 'MCP',
      op: 'MessageController_sendText',
      tool: 'openwa_message_send_text',
      access: 'WRITE',
      account_id: 'default',
      chat_id: PERSON_JID,
      outcome: 'OK',
      code: null,
      http_status: null,
      verification: 'VERIFIED',
      input_summary: '{"chatId":"+91 98111 12222","text":"Hi Asha"}',
      is_send: true,
    });
    expect(row?.reason).toHaveLength(500);
  });

  it('answers a gateway refusal as a failed, unverified run with its status', async () => {
    fake.on('GET', '/sessions/s1/groups/120363@g.us', { status: 404, json: { message: 'Group not found' } });
    const evidence = await run({ capability: 'GroupController_findOne', input: { groupId: '120363@g.us' } });
    expect(evidence).toMatchObject({ verification: 'UNVERIFIED', error: { code: 'NOT_FOUND', http_status: 404 } });
    expect(evidence.reasons[0]).toContain('It may still exist on WhatsApp');
    expect(await auditOf(evidence)).toMatchObject({ outcome: 'FAILED', code: 'NOT_FOUND', http_status: 404 });
  });

  it('answers an unreachable gateway as unverified, never as empty', async () => {
    fake.down = true;
    const evidence = await run({ capability: 'SessionController_findOne' });
    expect(evidence).toMatchObject({ verification: 'UNVERIFIED', error: { code: 'GATEWAY_UNREACHABLE', message: expect.stringContaining('WhatsApp gateway') } });
    expect(await auditOf(evidence)).toMatchObject({ outcome: 'FAILED' });
  });

  it('still says the gateway could not be reached when the failure has no words', async () => {
    fake.on('GET', '/sessions/s1', { throws: new Error('') });
    expect((await run({ capability: 'SessionController_findOne' })).error?.message).toBe('The WhatsApp gateway could not be reached.');
  });

  it('answers a gateway that is not set up on this server', async () => {
    jest.spyOn(gateway, 'gatewayClient').mockRejectedValueOnce(new Error('Gateway settings unreadable'));
    expect((await run()).error).toMatchObject({ code: 'GATEWAY_UNREACHABLE', message: 'Gateway settings unreadable' });
    jest.spyOn(gateway, 'gatewayClient').mockRejectedValueOnce(new Error(''));
    expect((await run()).error?.message).toBe('The WhatsApp gateway is not set up.');
  });
});
