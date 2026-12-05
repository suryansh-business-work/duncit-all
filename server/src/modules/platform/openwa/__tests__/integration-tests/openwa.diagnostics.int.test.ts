import * as gateway from '@modules/crm/whatsapp/whatsapp.gateway';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { ASSESSED_VERSION } from '../../capabilities/registry';
import { listOpenWaAccounts, resolveAccount, accountsThatCanRun } from '../../openwa.accounts';
import { openWaAnalytics } from '../../openwa.analytics';
import { listAudit, pruneAudit } from '../../openwa.audit';
import { diagnostics } from '../../openwa.diagnostics';
import { OpenWaAuditModel, OpenWaEventModel } from '../../openwa.model';
import { getOpenWaSettings, type OpenWaSettings } from '../../openwa.settings';
import { linkOpenWaAccount, startFakeOpenWa, stopFakeOpenWa, type FakeOpenWa } from '../fakeOpenWa';

/** Whether the integration works end to end, how it is used, its audit log and the accounts it sees. */
const URL = 'http://server:4000/openwa/webhook';
const saved = process.env.OPENWA_WEBHOOK_URL;
let fake: FakeOpenWa;
let settings: OpenWaSettings;
const stateOf = (d: Awaited<ReturnType<typeof diagnostics>>) => Object.fromEntries(d.checks.map((c) => [c.key, c.state]));
const messageOf = (d: Awaited<ReturnType<typeof diagnostics>>, key: string) => d.checks.find((c) => c.key === key)?.message;

function healthyGateway() {
  fake.on('GET', '/health', { json: { status: 'ok', version: ASSESSED_VERSION } });
  fake.on('GET', '/infra/engines/current', { json: { engineType: 'whatsapp-web.js' } });
  fake.on('GET', '/sessions/s1/webhooks', { json: [{ id: 'wh1', url: URL, active: true }] });
  fake.on('GET', '/webhooks/delivery-failures', { json: [] });
}

beforeAll(() => OpenWaEventModel.createIndexes());
beforeEach(async () => {
  fake = startFakeOpenWa();
  settings = await getOpenWaSettings();
  process.env.OPENWA_WEBHOOK_URL = URL;
});
afterEach(() => {
  stopFakeOpenWa();
  jest.restoreAllMocks();
  if (saved === undefined) delete process.env.OPENWA_WEBHOOK_URL;
  else process.env.OPENWA_WEBHOOK_URL = saved;
});

describe('diagnostics — a healthy integration', () => {
  it('reports every check OK with what it found', async () => {
    await linkOpenWaAccount();
    healthyGateway();
    await OpenWaEventModel.create({ idempotency_key: 'e1', event: 'message.ack', session_id: 's1', occurred_at: new Date(), received_at: new Date() });
    const d = await diagnostics(settings);
    expect(d).toMatchObject({
      reachable: true,
      gateway_version: ASSESSED_VERSION,
      assessed_version: ASSESSED_VERSION,
      version_drift: false,
      engine: 'whatsapp-web.js',
      unassessed: 0,
      events_last_24h: 1,
      delivery_failures: 0,
      webhooks: [{ account_id: 'default', status: 'REGISTERED' }],
      accounts: [{ id: 'default', status: 'CONNECTED' }],
    });
    expect(d.last_event_at).not.toBeNull();
    expect(stateOf(d)).toEqual({ gateway: 'OK', version: 'OK', registry: 'OK', engine: 'OK', baileys: 'WARN', groups: 'WARN', accounts: 'OK', webhooks: 'OK', events: 'OK', deliveries: 'OK' });
    expect(messageOf(d, 'baileys')).toBe('Baileys gateway: This stack runs no Baileys gateway (OPENWA_BAILEYS_INTERNAL_URL is not set).');
    expect(messageOf(d, 'groups')).toBe('No connected account can create groups: WhatsApp Web no longer can. Link a number on the Baileys engine in CRM › WhatsApp › Accounts › Add account.');
    expect(d.gateways).toEqual([
      { engine: 'whatsapp-web.js', configured: true, reachable: true, version: ASSESSED_VERSION, message: 'The gateway answers.' },
      { engine: 'baileys', configured: false, reachable: false, version: null, message: 'This stack runs no Baileys gateway (OPENWA_BAILEYS_INTERNAL_URL is not set).' },
    ]);
    expect(messageOf(d, 'gateway')).toBe('The gateway answers.');
    expect(messageOf(d, 'version')).toBe(`Gateway ${ASSESSED_VERSION}, as assessed.`);
    expect(messageOf(d, 'accounts')).toBe('1 of 1 linked accounts are connected.');
    expect(fake.callsTo('GET', '/webhooks/delivery-failures')[0].query).toEqual({ limit: '1000' });
  });
});

describe('diagnostics — the Baileys gateway', () => {
  beforeEach(() => {
    process.env.OPENWA_BAILEYS_INTERNAL_URL = 'http://baileys.test';
    process.env.OPENWA_API_MASTER_KEY = 'a-master-key-long-enough-for-the-gateway-0123456789';
  });
  afterEach(() => {
    delete process.env.OPENWA_BAILEYS_INTERNAL_URL;
    delete process.env.OPENWA_API_MASTER_KEY;
  });

  it('asks the Baileys gateway for its health, and finds an account that can create groups', async () => {
    await linkOpenWaAccount();
    await linkOpenWaAccount({ key: 'b1', session_id: 's2', phone: '918791234694', engine: 'baileys' });
    healthyGateway();
    fake.on('GET', '/sessions/s2/webhooks', { json: [{ id: 'wh2', url: URL, active: true }] });
    const d = await diagnostics(settings);
    expect(d.gateways[1]).toEqual({ engine: 'baileys', configured: true, reachable: true, version: ASSESSED_VERSION, message: 'The gateway answers.' });
    expect(stateOf(d)).toMatchObject({ baileys: 'OK', groups: 'OK' });
    expect(messageOf(d, 'baileys')).toBe(`Baileys gateway answers (${ASSESSED_VERSION}).`);
    expect(messageOf(d, 'groups')).toBe('A connected account can create WhatsApp groups.');
    expect(fake.calls.some((call) => call.origin === 'http://baileys.test' && call.path === '/health')).toBe(true);
  });

  it('warns when the Baileys gateway does not answer, without a version', async () => {
    await linkOpenWaAccount();
    healthyGateway();
    fake.on('GET', '/health', (call) => (call.origin === 'http://baileys.test' ? { status: 503, json: { message: 'down' } } : { json: { status: 'ok', version: ASSESSED_VERSION } }));
    const d = await diagnostics(settings);
    expect(d.gateways[1]).toMatchObject({ engine: 'baileys', configured: true, reachable: false, version: null });
    expect(stateOf(d).baileys).toBe('WARN');
  });
});

describe('diagnostics — what goes wrong', () => {
  it('warns of a gateway version the registry was not assessed on, of failed deliveries, and of silence', async () => {
    await linkOpenWaAccount();
    healthyGateway();
    fake.on('GET', '/health', { json: { version: '0.40.0' } });
    fake.on('GET', '/webhooks/delivery-failures', { json: [{}, {}, {}] });
    const d = await diagnostics(settings);
    expect(d).toMatchObject({ version_drift: true, delivery_failures: 3, events_last_24h: 0, last_event_at: null });
    expect(stateOf(d)).toMatchObject({ version: 'WARN', deliveries: 'WARN', events: 'WARN' });
    expect(messageOf(d, 'version')).toBe(`Gateway runs 0.40.0; the registry was assessed on ${ASSESSED_VERSION}. Run scripts/openwa-capabilities.mjs --write and assess the changes.`);
    expect(messageOf(d, 'deliveries')).toBe('3 deliveries failed; replay them with openwa_webhooks_list_redrive_delivery_failures.');
  });

  it('never says no deliveries failed when it could not read them', async () => {
    await linkOpenWaAccount();
    healthyGateway();
    fake.on('GET', '/webhooks/delivery-failures', { status: 500, json: { message: 'boom' } });
    let d = await diagnostics(settings);
    expect(d.delivery_failures).toBeNull();
    expect(stateOf(d).deliveries).toBe('WARN');
    expect(messageOf(d, 'deliveries')).toBe('Unknown number of deliveries failed; replay them with openwa_webhooks_list_redrive_delivery_failures.');
    fake.on('GET', '/webhooks/delivery-failures', { json: { failures: [] } });
    d = await diagnostics(settings);
    expect(d.delivery_failures).toBeNull();
    fake.on('GET', '/webhooks/delivery-failures', { networkError: true });
    expect((await diagnostics(settings)).delivery_failures).toBeNull();
  });

  it('reports a version the gateway does not give, an engine it does not name, and webhooks that are missing', async () => {
    await linkOpenWaAccount({ status: 'DISCONNECTED' });
    fake.on('GET', '/health', { json: { status: 'ok' } });
    fake.on('GET', '/sessions/s1/webhooks', { json: [] });
    fake.on('GET', '/webhooks/delivery-failures', { json: [] });
    const d = await diagnostics(settings);
    expect(d).toMatchObject({ gateway_version: null, version_drift: false, engine: null });
    expect(stateOf(d)).toMatchObject({ version: 'OK', engine: 'WARN', accounts: 'FAIL', webhooks: 'WARN' });
    expect(messageOf(d, 'version')).toBe('Gateway version not reported, as assessed.');
    expect(messageOf(d, 'accounts')).toBe('No linked account is connected; link one in CRM › WhatsApp.');
    expect(messageOf(d, 'webhooks')).toBe('default: Duncit’s webhook is not registered on this account yet.');
  });

  it('fails the gateway check when it refuses, and skips what needs it', async () => {
    await linkOpenWaAccount();
    fake.on('GET', '/health', { status: 503, json: { message: 'Starting up' } });
    const d = await diagnostics(settings);
    expect(d).toMatchObject({ reachable: false, engine: null, webhooks: [], delivery_failures: null });
    expect(stateOf(d)).toMatchObject({ gateway: 'FAIL', webhooks: 'WARN' });
    expect(messageOf(d, 'gateway')).toBe('The gateway does not answer: Starting up');
    expect(messageOf(d, 'webhooks')).toBe('No account has a gateway session yet.');
    expect(fake.callsTo('GET', '/webhooks')).toEqual([]);
  });

  it('names the HTTP status of a refusal with no words, and an unreachable gateway', async () => {
    await linkOpenWaAccount();
    fake.on('GET', '/health', { status: 502, text: '' });
    expect(messageOf(await diagnostics(settings), 'gateway')).toBe('The gateway does not answer: HTTP 502');
    fake.on('GET', '/health', { networkError: true });
    expect(messageOf(await diagnostics(settings), 'gateway')).toBe('The gateway does not answer: The WhatsApp gateway could not be reached.');
    fake.on('GET', '/health', { throws: new Error('') });
    expect(messageOf(await diagnostics(settings), 'gateway')).toBe('The gateway does not answer: The gateway could not be reached.');
  });

  it('says the gateway is not set up when its settings cannot be read', async () => {
    jest.spyOn(gateway, 'gatewayClient').mockRejectedValueOnce(new Error('unreadable'));
    expect(messageOf(await diagnostics(settings), 'gateway')).toBe('The gateway does not answer: unreadable');
    jest.spyOn(gateway, 'gatewayClient').mockRejectedValueOnce(new Error(''));
    const d = await diagnostics(settings);
    expect(messageOf(d, 'gateway')).toBe('The gateway does not answer: The WhatsApp gateway is not set up.');
    expect(d.accounts).toEqual([]);
  });
});

describe('openWaAnalytics', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  const day = (n: number, hour = 10) => new Date(Date.UTC(2026, 11, 1 - n, hour));
  const audit = (at: Date, extra: Record<string, unknown>) => ({ at, op: 'MessageController_sendText', access: 'WRITE', outcome: 'OK', via: 'PORTAL', ...extra });

  beforeEach(async () => {
    await OpenWaAuditModel.create([
      audit(day(0), { is_send: true, account_id: 'default' }),
      audit(day(0), { outcome: 'REFUSED', code: 'RATE_LIMITED', via: 'MCP' }),
      audit(day(1), { op: 'SessionController_findAll', access: 'READ', outcome: 'FAILED', code: null }),
      audit(day(1), { is_send: true, account_id: 'second', via: 'MCP' }),
      audit(day(1), { is_send: true, account_id: 'second', outcome: 'FAILED', code: 'GATEWAY_ERROR' }),
      audit(day(40), { op: 'Old_op' }),
    ]);
    await OpenWaEventModel.create([
      { idempotency_key: 'e1', event: 'message.ack', session_id: 's1', occurred_at: now, received_at: day(0) },
      { idempotency_key: 'e2', event: 'message.ack', session_id: 's1', occurred_at: now, received_at: day(1) },
      { idempotency_key: 'e3', event: 'group.join', session_id: 's1', occurred_at: now, received_at: day(2) },
      { idempotency_key: 'e4', event: 'group.join', session_id: 's1', occurred_at: now, received_at: day(60) },
    ]);
  });

  it('counts calls by day and outcome, the tools used, by whom, refusals, sends and events', async () => {
    expect(await openWaAnalytics(30, now)).toEqual({
      days: 30,
      since: '2026-11-01T12:00:00.000Z',
      timezone: 'UTC',
      calls: 5,
      calls_by_day: [
        { day: '2026-11-30', ok: 1, refused: 0, failed: 2 },
        { day: '2026-12-01', ok: 1, refused: 1, failed: 0 },
      ],
      top_capabilities: [
        { key: 'MessageController_sendText', count: 4 },
        { key: 'SessionController_findAll', count: 1 },
      ],
      by_via: [
        { key: 'PORTAL', count: 3 },
        { key: 'MCP', count: 2 },
      ],
      refusals_by_code: [
        { key: '—', count: 1 },
        { key: 'GATEWAY_ERROR', count: 1 },
        { key: 'RATE_LIMITED', count: 1 },
      ],
      sends_by_account: [
        { key: 'default', count: 1 },
        { key: 'second', count: 1 },
      ],
      events: 3,
      events_by_type: [
        { key: 'message.ack', count: 2 },
        { key: 'group.join', count: 1 },
      ],
    });
  });

  it('holds the window between one and ninety whole days, thirty by default', async () => {
    expect((await openWaAnalytics(null, now)).days).toBe(30);
    expect((await openWaAnalytics(undefined)).days).toBe(30);
    expect((await openWaAnalytics(0, now)).days).toBe(1);
    expect((await openWaAnalytics(500, now)).calls).toBe(6);
    expect((await openWaAnalytics(7.9, now)).days).toBe(7);
  });
});

describe('listAudit / pruneAudit', () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 10, minute));
  beforeEach(async () => {
    await OpenWaAuditModel.create([
      { at: at(1), user_id: 'u1', via: 'PORTAL', op: 'A', access: 'READ', account_id: 'default', chat_id: 'c1', outcome: 'OK' },
      { at: at(2), user_id: 'u2', via: 'MCP', op: 'B', tool: 'openwa_b', access: 'WRITE', account_id: 'second', outcome: 'REFUSED', code: 'RATE_LIMITED', reason: 'why' },
      { at: at(3), user_id: 'u1', via: 'MCP', op: 'A', access: 'READ', outcome: 'FAILED', http_status: 503 },
    ]);
  });
  const ops = async (filter: Parameters<typeof listAudit>[0], page?: number, size?: number) => (await listAudit(filter, page, size)).items.map((row) => `${row.op}${row.at.slice(15, 16)}`);

  it('lists the newest first, every field of each run', async () => {
    const page = await listAudit({});
    expect(page).toMatchObject({ total: 3, page: 1, page_size: 50 });
    expect(page.items[1]).toEqual({
      id: expect.any(String),
      at: at(2).toISOString(),
      user_id: 'u2',
      user_name: '',
      via: 'MCP',
      op: 'B',
      tool: 'openwa_b',
      access: 'WRITE',
      account_id: 'second',
      chat_id: null,
      outcome: 'REFUSED',
      code: 'RATE_LIMITED',
      http_status: null,
      verification: null,
      reason: 'why',
      input_summary: '',
      duration_ms: 0,
    });
  });

  it('filters by each field and by time, and pages', async () => {
    expect(await ops({ op: 'A', user_id: 'u1' })).toEqual(['A3', 'A1']);
    expect(await ops({ outcome: 'REFUSED', access: 'WRITE', via: 'MCP', account_id: 'second' })).toEqual(['B2']);
    expect(await ops({ chat_id: 'c1' })).toEqual(['A1']);
    expect(await ops({ since: at(2).toISOString(), until: at(3).toISOString() })).toEqual(['B2']);
    expect(await ops({ op: '', since: null })).toHaveLength(3);
    expect(await ops({}, 2, 2)).toEqual(['A1']);
    expect(await listAudit({}, 0, 1_000)).toMatchObject({ page: 1, page_size: 100 });
    expect(await listAudit({}, null, 0)).toMatchObject({ page: 1, page_size: 1 });
  });

  it('fills what an old row leaves out', async () => {
    await OpenWaAuditModel.collection.insertOne({ at: at(9), op: 'Old', access: 'READ', outcome: 'OK', via: 'SYSTEM' });
    expect((await listAudit({})).items[0]).toMatchObject({ op: 'Old', user_id: null, user_name: '', tool: null, account_id: null, code: null, reason: '', input_summary: '', duration_ms: 0 });
  });

  it('dates a run when it is written', async () => {
    const before = Date.now();
    const row = await OpenWaAuditModel.create({ op: 'Now', access: 'READ', outcome: 'OK' });
    expect(row.at.getTime()).toBeGreaterThanOrEqual(before);
    expect(row.via).toBe('PORTAL');
  });

  it('drops rows past the retention and says how many', async () => {
    expect(await pruneAudit(30, new Date('2027-01-15T00:00:00Z'))).toBe(3);
    jest.spyOn(OpenWaAuditModel, 'deleteMany').mockResolvedValueOnce({ acknowledged: false } as never);
    expect(await pruneAudit(30)).toBe(0);
  });
});

describe('listOpenWaAccounts / resolveAccount', () => {
  it('lists the primary account first, with what is blocked', async () => {
    await linkOpenWaAccount({ key: 'second', session_id: 's2', phone: null, push_name: '' });
    await linkOpenWaAccount({ push_name: 'Duncit' });
    await WaConnectionModel.collection.insertOne({ key: 'raw' });
    expect(await listOpenWaAccounts({ ...settings, blocked_accounts: ['second'] })).toEqual([
      { id: 'default', phone: '918791234693', name: 'Duncit', status: 'CONNECTED', is_primary: true, blocked: false, engine: 'whatsapp-web.js' },
      { id: 'raw', phone: null, name: null, status: 'DISCONNECTED', is_primary: false, blocked: false, engine: 'whatsapp-web.js' },
      { id: 'second', phone: null, name: null, status: 'CONNECTED', is_primary: false, blocked: true, engine: 'whatsapp-web.js' },
    ]);
  });

  it('resolves an account without a session or a status as having neither', async () => {
    await WaConnectionModel.collection.insertOne({ key: 'raw' });
    expect(await resolveAccount('raw', settings)).toEqual({ ok: true, account: { id: 'raw', phone: null, status: 'DISCONNECTED', sessionId: '', engine: 'whatsapp-web.js' } });
  });

  it('prefers a connected account whose engine can run the capability, and keeps a named one as named', async () => {
    await linkOpenWaAccount();
    await linkOpenWaAccount({ key: 'b1', session_id: 's2', phone: '918791234694', engine: 'baileys' });
    const catalog = { engines: 'baileys' as const };
    expect(await resolveAccount(null, settings, catalog)).toMatchObject({ ok: true, account: { id: 'b1', engine: 'baileys', sessionId: 's2' } });
    expect(await resolveAccount(null, settings, { engines: 'wwjs' })).toMatchObject({ ok: true, account: { id: 'default', engine: 'whatsapp-web.js' } });
    expect(await resolveAccount(null, { ...settings, blocked_accounts: ['b1'] }, catalog)).toMatchObject({ ok: true, account: { id: 'default' } });
    expect(await resolveAccount('default', settings, catalog)).toMatchObject({ ok: true, account: { id: 'default' } });
    expect(await accountsThatCanRun(catalog, settings)).toEqual(['+918791234694 (account b1)']);
    expect(await accountsThatCanRun({ engines: 'both' }, settings)).toEqual(['+918791234693 (account default)', '+918791234694 (account b1)']);
    expect(await accountsThatCanRun(catalog, settings, { except: 'b1' })).toEqual([]);
    expect(await accountsThatCanRun(catalog, settings, { firstEngine: 'baileys' })).toEqual(['+918791234693 (account default)', '+918791234694 (account b1)']);
    expect(await accountsThatCanRun({ engines: 'wwjs' }, settings, { firstEngine: 'baileys' })).toEqual([]);
    await linkOpenWaAccount({ key: 'nophone', session_id: 's5', phone: null, engine: 'baileys' });
    expect(await accountsThatCanRun(catalog, settings)).toEqual(['+918791234694 (account b1)', 'account nophone']);
  });
});
