import * as gateway from '@modules/crm/whatsapp/whatsapp.gateway';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import type { AuthUser } from '@context';
import { ASSESSED_VERSION, CAPABILITIES, RUNNABLE } from '../../capabilities/registry';
import { coverage } from '../../openwa.coverage';
import { coverageView, inputSchemaJson } from '../../openwa.coverage-view';
import { PROBES, runLiveChecks } from '../../openwa.live-checks';
import { OpenWaAuditModel, OpenWaLiveCheckModel } from '../../openwa.model';
import { getOpenWaSettings, type OpenWaSettings } from '../../openwa.settings';
import { linkOpenWaAccount, startFakeOpenWa, stopFakeOpenWa, type FakeOpenWa } from '../fakeOpenWa';

/** The coverage matrix, as Tech › OpenWA › Coverage shows it, and the live checks that test it. */
let fake: FakeOpenWa;
let settings: OpenWaSettings;
const USER: AuthUser = { id: 'tech-1', email: 'tech@duncit.com', roles: ['TECH_MANAGER'] };
const check = (op: string, verification: string, message = '') =>
  OpenWaLiveCheckModel.create({ op, verification, message, checked_at: new Date('2026-12-01T00:00:00Z'), http_status: verification === 'UNVERIFIED' ? 503 : null });

beforeAll(() => OpenWaLiveCheckModel.createIndexes());
beforeEach(async () => {
  fake = startFakeOpenWa();
  settings = await getOpenWaSettings();
});
afterEach(() => {
  stopFakeOpenWa();
  jest.restoreAllMocks();
});

describe('coverage', () => {
  it('counts every gateway operation by status, access, area and exclusion reason', async () => {
    const matrix = await coverage(settings, null);
    expect(matrix.total).toBe(CAPABILITIES.length);
    expect(matrix.rows).toHaveLength(CAPABILITIES.length);
    const count = (key: string) => matrix.by_status.find((c) => c.key === key)?.count;
    expect(count('IMPLEMENTED')).toBe(CAPABILITIES.filter((c) => c.status === 'IMPLEMENTED').length);
    expect(count('EXCLUDED')).toBe(CAPABILITIES.filter((c) => c.status === 'EXCLUDED').length);
    expect(matrix.by_status.map((c) => c.key)).toEqual([...matrix.by_status.map((c) => c.key)].sort((a, b) => a.localeCompare(b)));
    expect(matrix.by_reason.reduce((sum, c) => sum + c.count, 0)).toBe(CAPABILITIES.filter((c) => c.reason).length);
    expect(matrix.by_access.reduce((sum, c) => sum + c.count, 0)).toBe(CAPABILITIES.length);
    expect(matrix.by_area.find((c) => c.key === 'messages')?.count).toBe(CAPABILITIES.filter((c) => c.area === 'messages').length);
  });

  it('marks what is switched on, what this engine can do, and the last live test of each', async () => {
    await check('SessionController_findAll', 'VERIFIED');
    await check('HealthController_check', 'UNVERIFIED', 'down');
    await check('AuthController_create', 'VERIFIED');
    const matrix = await coverage({ ...settings, disabled_capabilities: ['StatusController_sendTextStatus'] }, 'baileys');
    const rowOf = (op: string) => matrix.rows.find((row) => row.op === op);
    expect(rowOf('SessionController_findAll')).toMatchObject({ enabled: true, engine_supported: true, test: { verification: 'VERIFIED', http_status: null, message: '' }, gap: null });
    expect(rowOf('HealthController_check')).toMatchObject({ gap: 'Last live test failed: down', test: { http_status: 503 } });
    expect(rowOf('ChannelController_findAll')).toMatchObject({ engine_supported: false, gap: 'Implemented, but no connected account runs an engine that can do it (wwjs only): link an account on that engine.' });
    expect(rowOf('StatusController_sendTextStatus')).toMatchObject({ enabled: false, gap: 'Implemented, switched off in Settings.' });
    expect(rowOf('AuthController_create')).toMatchObject({ enabled: false, gap: null });
    expect(rowOf('GroupController_findOne')).toMatchObject({ test: null, gap: 'Implemented, not yet verified against the live gateway (no OK live check or run).' });
    expect(matrix.tested).toBe(2);
    expect(matrix.verified).toBe(1);
    expect(matrix.gaps).toBe(matrix.rows.filter((row) => row.gap).length);
    expect((await coverage(settings, null)).rows.find((row) => row.op === 'ChannelController_findAll')?.engine_supported).toBeNull();
  });

  it('reads a stored test that left out its status and message as having neither', async () => {
    await OpenWaLiveCheckModel.collection.insertOne({ op: 'SessionController_findAll', verification: 'VERIFIED', checked_at: new Date('2026-12-01T00:00:00Z') });
    const row = (await coverage(settings, null)).rows.find((r) => r.op === 'SessionController_findAll');
    expect(row?.test).toEqual({ verification: 'VERIFIED', checked_at: '2026-12-01T00:00:00.000Z', http_status: null, message: '' });
  });

  it('filters by status, access, area, words and gaps — the totals stay whole', async () => {
    const ops = async (filter: Parameters<typeof coverage>[2]) => (await coverage(settings, null, filter)).rows;
    expect((await ops({ status: 'EXCLUDED' })).every((row) => row.status === 'EXCLUDED')).toBe(true);
    expect((await ops({ access: 'DESTRUCTIVE', area: 'groups' })).every((row) => row.access === 'DESTRUCTIVE' && row.area === 'groups')).toBe(true);
    expect((await ops({ search: '  SEND-TEXT ' })).map((row) => row.op)).toEqual(expect.arrayContaining(['MessageController_sendText', 'StatusController_sendTextStatus']));
    expect((await ops({ search: 'openwa_message_react' })).map((row) => row.op)).toEqual(['MessageController_react']);
    expect((await ops({ search: 'List audit logs' })).map((row) => row.op)).toContain('AuditController_findAll');
    expect((await ops({ search: 'zzz-nothing' }))).toEqual([]);
    expect((await ops({ search: '   ' }))).toHaveLength(CAPABILITIES.length);
    const gaps = await ops({ gaps_only: true });
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.every((row) => row.gap)).toBe(true);
    expect((await coverage(settings, null, { status: 'EXISTING' })).total).toBe(CAPABILITIES.length);
  });
});

describe('coverage — the numbers on top', () => {
  const audit = (op: string, outcome: string, at: string, extra: Record<string, unknown> = {}) =>
    OpenWaAuditModel.create({ op, access: 'READ', outcome, at: new Date(at), ...extra });
  const BOTH = ['whatsapp-web.js', 'baileys'];
  const eligible = CAPABILITIES.filter((c) => c.status !== 'EXCLUDED');
  const mapped = CAPABILITIES.filter((c) => c.status === 'IMPLEMENTED' || c.status === 'EXISTING');
  const pct = (part: number, whole: number) => Math.round((part / whole) * 1000) / 10;

  it('reads each operation’s last OK and failed run from the audit log, within 90 days, refusals left out', async () => {
    const now = Date.now();
    const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();
    await audit('GroupController_findOne', 'OK', daysAgo(2));
    await audit('GroupController_findOne', 'OK', daysAgo(5));
    await audit('HealthController_check', 'FAILED', daysAgo(4), { code: 'GATEWAY_TIMEOUT' });
    await audit('HealthController_check', 'FAILED', daysAgo(1), { code: 'GATEWAY_ERROR', http_status: 502 });
    await audit('SessionController_findOne', 'FAILED', daysAgo(1));
    await audit('MessageController_sendText', 'REFUSED', daysAgo(1), { code: 'RATE_LIMITED' });
    await audit('LabelController_findAll', 'OK', daysAgo(120));

    const matrix = await coverage(settings, BOTH);
    const rowOf = (op: string) => matrix.rows.find((row) => row.op === op);
    expect(rowOf('GroupController_findOne')).toMatchObject({ verified: true, last_ok_at: daysAgo(2), last_failed_at: null, gap: null });
    expect(rowOf('HealthController_check')).toMatchObject({ verified: false, last_failed_at: daysAgo(1), last_failure: 'GATEWAY_ERROR · HTTP 502', gap: 'Its last run failed: GATEWAY_ERROR · HTTP 502' });
    expect(rowOf('SessionController_findOne')).toMatchObject({ last_failure: null, gap: 'Its last run failed: see the audit log' });
    expect(rowOf('MessageController_sendText')).toMatchObject({ last_ok_at: null, last_failed_at: null, verified: false });
    expect(rowOf('LabelController_findAll')).toMatchObject({ last_ok_at: null, verified: false });
    expect(matrix).toMatchObject({ last_ok_at: daysAgo(2), last_failed_at: daysAgo(1), failed: 2 });
  });

  it('counts each stage once both engines are connected, by area and by engine', async () => {
    const matrix = await coverage(settings, BOTH);
    const enabled = mapped.filter((c) => !settings.disabled_capabilities.includes(c.op));
    expect(matrix).toMatchObject({
      engines: BOTH,
      eligible: eligible.length,
      mapped: mapped.length,
      missing: eligible.length - mapped.length,
      discoverable: mapped.filter((c) => c.tool).length,
      enabled: enabled.length,
      disabled: mapped.length - enabled.length,
      executable: enabled.length,
      engine_unsupported: 0,
      live_tested: 0,
      failed: 0,
      excluded: CAPABILITIES.length - eligible.length,
      coverage_pct: pct(mapped.length, eligible.length),
      executable_pct: pct(enabled.length, eligible.length),
      verified_pct: 0,
      last_ok_at: null,
      last_failed_at: null,
    });
    expect(matrix.pending_verification).toBe(CAPABILITIES.filter((c) => c.status === 'IMPLEMENTED' && !settings.disabled_capabilities.includes(c.op)).length);
    const messages = matrix.by_area_coverage.find((area) => area.area === 'messages');
    const inMessages = eligible.filter((c) => c.area === 'messages');
    expect(messages).toEqual({
      area: 'messages',
      eligible: inMessages.length,
      mapped: inMessages.filter((c) => mapped.includes(c)).length,
      executable: inMessages.filter((c) => enabled.includes(c)).length,
      verified: 0,
      coverage_pct: pct(inMessages.filter((c) => mapped.includes(c)).length, inMessages.length),
    });
    expect(matrix.by_area_coverage.map((area) => area.area)).toEqual([...new Set(CAPABILITIES.map((c) => c.area))].sort());
    expect(matrix.by_engine).toEqual([
      { engine: 'whatsapp-web.js', connected: true, can_run: mapped.filter((c) => c.engines !== 'baileys').length, only_here: mapped.filter((c) => c.engines === 'wwjs').length, coverage_pct: pct(mapped.filter((c) => c.engines !== 'baileys').length, mapped.length) },
      { engine: 'baileys', connected: true, can_run: mapped.filter((c) => c.engines !== 'wwjs').length, only_here: mapped.filter((c) => c.engines === 'baileys').length, coverage_pct: pct(mapped.filter((c) => c.engines !== 'wwjs').length, mapped.length) },
    ]);
  });

  it('leaves out of what can run now what only the engine nobody connected can do', async () => {
    const matrix = await coverage(settings, ['whatsapp-web.js']);
    const baileysOnly = mapped.filter((c) => c.engines === 'baileys');
    expect(baileysOnly.length).toBeGreaterThan(0);
    expect(matrix.engine_unsupported).toBe(baileysOnly.length);
    expect(matrix.by_engine.find((e) => e.engine === 'baileys')?.connected).toBe(false);
    expect(matrix.rows.find((row) => row.op === baileysOnly[0].op)).toMatchObject({ executable: false, engine_supported: false });
  });
});

describe('inputSchemaJson', () => {
  it('is the JSON Schema an AI client is shown, built once; null for what Duncit does not run', () => {
    const json = inputSchemaJson('MessageController_sendText');
    expect(JSON.parse(json ?? '')).toMatchObject({ type: 'object', required: ['chatId', 'text'], additionalProperties: false });
    expect(inputSchemaJson('MessageController_sendText')).toBe(json);
    expect(inputSchemaJson('AuthController_create')).toBeNull();
  });
});

describe('coverageView', () => {
  it('adds the assessed version, the engine running now and each runnable tool’s input schema', async () => {
    await linkOpenWaAccount();
    fake.on('GET', '/infra/engines/current', { json: { engineType: 'whatsapp-web.js' } });
    const view = await coverageView(settings, { status: 'IMPLEMENTED', area: 'messages' });
    expect(view).toMatchObject({ assessed_version: ASSESSED_VERSION, engine: 'whatsapp-web.js', total: CAPABILITIES.length });
    expect(view.returned).toBe(view.rows.length);
    expect(view.engines).toEqual(['whatsapp-web.js']);
    expect(view.rows.find((row) => row.op === 'MessageController_sendText')?.input_schema_json).toContain('"chatId"');
    expect(view.rows.find((row) => row.op === 'MessageController_getChatHistory')?.input_schema_json).toBeNull();
  });

  it('shows the matrix without an engine when the gateway is not set up', async () => {
    jest.spyOn(gateway, 'gatewayClient').mockRejectedValueOnce(new Error('unreadable'));
    expect((await coverageView(settings, {})).engine).toBeNull();
  });

  it('counts what the engines of the connected accounts can do, an older row without one on the default', async () => {
    await WaConnectionModel.collection.insertOne({ key: 'legacy', status: 'CONNECTED', phone: '918791234696' });
    await linkOpenWaAccount({ key: 'b1', session_id: 's2', phone: '918791234694', engine: 'baileys' });
    await linkOpenWaAccount({ key: 'off', session_id: 's3', phone: '918791234695', engine: 'baileys', status: 'DISCONNECTED' });
    fake.on('GET', '/infra/engines/current', { json: { engineType: 'whatsapp-web.js' } });
    const view = await coverageView(settings, {});
    expect([...view.engines].sort()).toEqual(['baileys', 'whatsapp-web.js']);
    expect(view.engine_unsupported).toBe(0);
  });

  it('falls back to what the first gateway runs when no account is connected', async () => {
    await linkOpenWaAccount({ status: 'DISCONNECTED' });
    fake.on('GET', '/infra/engines/current', { json: { engineType: 'baileys' } });
    expect((await coverageView(settings, {})).engines).toEqual(['baileys']);
  });
});

describe('runLiveChecks', () => {
  const request = (accountId: string | null = null) => ({ user: USER, userName: 'tech@duncit.com', via: 'PORTAL' as const, accountId, settings });

  it('tries every probe once, reads only, and keeps one result per operation', async () => {
    await linkOpenWaAccount();
    fake.on('GET', '/sessions', { json: { items: [{ id: 's1' }], total: 1 } });
    fake.on('GET', '/health', { status: 503, json: { message: 'starting' } });
    const results = await runLiveChecks(request());
    expect(results.map((r) => r.op)).toEqual(PROBES.map((p) => p.op));
    expect(fake.calls.every((call) => call.method === 'GET')).toBe(true);
    expect(fake.callsTo('GET', '/sessions').find((call) => call.path === '/sessions')?.query).toEqual({ limit: '1' });
    expect(results.find((r) => r.op === 'SessionController_findAll')).toEqual({ op: 'SessionController_findAll', tool: 'openwa_session_find_all', verification: 'VERIFIED', http_status: null, message: '' });
    expect(results.find((r) => r.op === 'HealthController_check')).toMatchObject({ verification: 'UNVERIFIED', http_status: 503, message: expect.stringContaining('starting') });
    expect(results.find((r) => r.op === 'StatsController_getOverview')).toMatchObject({ verification: 'NO_DATA', message: 'The gateway answered and holds nothing for this request.' });
    await runLiveChecks(request());
    expect(await OpenWaLiveCheckModel.countDocuments()).toBe(PROBES.length);
    expect(await OpenWaLiveCheckModel.findOne({ op: 'HealthController_check' }).lean()).toMatchObject({ verification: 'UNVERIFIED', http_status: 503, checked_by: 'tech-1' });
    expect(await OpenWaLiveCheckModel.findOne({ op: 'SessionController_findOne' }).lean()).toMatchObject({ account_id: 'default' });
  });

  it('runs the probes on the account named, and still checks those that take no account', async () => {
    await linkOpenWaAccount();
    await linkOpenWaAccount({ key: 'second', session_id: 's2' });
    fake.on('GET', '/health', { json: { status: 'ok' } });
    const results = await runLiveChecks(request('second'));
    expect(fake.callsTo('GET', '/sessions/s2').length).toBeGreaterThan(0);
    expect(fake.callsTo('GET', '/sessions/s1')).toEqual([]);
    expect(results.find((r) => r.op === 'HealthController_check')?.verification).toBe('VERIFIED');
    expect(results.find((r) => r.op === 'AuditController_findAll')?.verification).not.toBe('UNVERIFIED');
  });

  it('records a failed probe with the reason it failed', async () => {
    const results = await runLiveChecks(request());
    expect(results.find((r) => r.op === 'SessionController_findOne')).toMatchObject({ verification: 'UNVERIFIED', message: expect.stringContaining('No WhatsApp account is linked') });
    expect(RUNNABLE.length).toBeGreaterThan(PROBES.length);
  });
});
