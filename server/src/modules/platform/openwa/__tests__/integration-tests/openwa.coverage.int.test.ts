import * as gateway from '@modules/crm/whatsapp/whatsapp.gateway';
import type { AuthUser } from '@context';
import { ASSESSED_VERSION, CAPABILITIES, RUNNABLE } from '../../capabilities/registry';
import { coverage } from '../../openwa.coverage';
import { coverageView, inputSchemaJson } from '../../openwa.coverage-view';
import { PROBES, runLiveChecks } from '../../openwa.live-checks';
import { OpenWaLiveCheckModel } from '../../openwa.model';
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
    const matrix = await coverage(settings, 'baileys');
    const rowOf = (op: string) => matrix.rows.find((row) => row.op === op);
    expect(rowOf('SessionController_findAll')).toMatchObject({ enabled: true, engine_supported: true, test: { verification: 'VERIFIED', http_status: null, message: '' }, gap: null });
    expect(rowOf('HealthController_check')).toMatchObject({ gap: 'Last live test failed: down', test: { http_status: 503 } });
    expect(rowOf('ChannelController_findAll')).toMatchObject({ engine_supported: false, gap: 'Implemented, but the engine the gateway runs cannot do it (wwjs only).' });
    expect(rowOf('StatusController_sendTextStatus')).toMatchObject({ enabled: false, gap: 'Implemented, switched off in Settings.' });
    expect(rowOf('AuthController_create')).toMatchObject({ enabled: false, gap: null });
    expect(rowOf('GroupController_findOne')).toMatchObject({ test: null, gap: 'Implemented, not yet tested against the live gateway.' });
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
    expect(view.rows.find((row) => row.op === 'MessageController_sendText')?.input_schema_json).toContain('"chatId"');
    expect(view.rows.find((row) => row.op === 'MessageController_getChatHistory')?.input_schema_json).toBeNull();
  });

  it('shows the matrix without an engine when the gateway is not set up', async () => {
    jest.spyOn(gateway, 'gatewayClient').mockRejectedValueOnce(new Error('unreadable'));
    expect((await coverageView(settings, {})).engine).toBeNull();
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
