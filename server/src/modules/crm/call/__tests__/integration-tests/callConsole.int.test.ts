/**
 * The Communications portal's Calls section against a real database: every
 * call with its carrier and cost (old logs read as Twilio), per-carrier
 * totals and the AI agent's latency over a period, the Vobiz account and call
 * records read through a stubbed Vobiz API, re-reading one call's cost, and
 * who may read any of it.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { communicationLogResolvers } from '@modules/crm/communicationLog/communicationLog.resolver';
import { CallEventModel } from '../../events/callEvent.model';
import { callLogsTable, callStats, providerFilter, vobizAccount, vobizCallRecord, vobizCallRecords, vobizLiveCallStatus } from '../../console/callConsole.service';
import { crmCallConsoleResolvers } from '../../console/callConsole.resolver';

const mockEnv = getRuntimeEnvValue as jest.Mock;
const fetchMock = jest.fn();
const lead = new Types.ObjectId().toString();
const VOBIZ_ENV: Record<string, string> = { VOBIZ_AUTH_ID: 'MA_1', VOBIZ_AUTH_TOKEN: 'tok', VOBIZ_PHONE_NUMBER: '+918000000000' };
let env: Record<string, string> = {};
const answer = (status: number, body: unknown) => ({ ok: status < 300, status, text: async () => JSON.stringify(body) });

const call = (metadata: Record<string, unknown>, over: Record<string, unknown> = {}) =>
  communicationLogService.create({
    type: 'CALL',
    entity_type: 'VENUE_LEAD',
    entity_id: lead,
    contact_value: '+919800000000',
    status: 'COMPLETED',
    created_by: 'agent1',
    metadata,
    ...over,
  });

beforeAll(() => CallEventModel.createIndexes());

beforeEach(() => {
  env = { ...VOBIZ_ENV };
  mockEnv.mockImplementation(async (key: string) => env[key] ?? '');
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('callLogsTable', () => {
  it('lists every call with its carrier and billed cost, and narrows to one carrier', async () => {
    const vobiz = await call({ mode: 'AI', provider: 'VOBIZ', engine: 'REALTIME', ai_model: 'gpt-x', cost: { amount: 0.95, currency: 'INR', billed_seconds: 61, hangup_cause: 'Normal Hangup' } });
    await call({ mode: 'PORTAL' });
    await call({ mode: 'DEVICE' });
    await communicationLogService.create({ type: 'EMAIL', entity_type: 'VENUE_LEAD', entity_id: lead, contact_value: 'a@b.c' });

    const all = await callLogsTable({ page: 1, page_size: 25 });
    expect(all.total).toBe(3);
    const vobizRow = all.rows.find((r) => r.id === vobiz.id);
    expect(vobizRow).toMatchObject({ call_provider: 'VOBIZ', ai_engine: 'REALTIME', ai_model: 'gpt-x', cost_amount: 0.95, cost_currency: 'INR', billed_seconds: 61, hangup_cause: 'Normal Hangup' });
    expect(all.rows.find((r) => r.mode === 'DEVICE')?.call_provider).toBeNull();

    expect((await callLogsTable({}, 'VOBIZ')).rows.map((r) => r.id)).toEqual([vobiz.id]);
    const twilio = await callLogsTable({}, 'TWILIO');
    expect(twilio.rows.map((r) => r.call_provider)).toEqual(['TWILIO']);
    expect(providerFilter(null)).toEqual({});
  });

  it('filters by direction and by the purpose of the number an incoming call came in on', async () => {
    const support = await call({ mode: 'PORTAL', provider: 'VOBIZ', purpose: 'inbound_support' }, { direction: 'INBOUND' });
    const ai = await call({ mode: 'AI', provider: 'VOBIZ', purpose: 'ai_calls' }, { direction: 'INBOUND' });
    const outgoing = await call({ mode: 'PORTAL', provider: 'VOBIZ' });

    const inbound = await callLogsTable({ filters: [{ field: 'direction', op: 'eq', value: 'INBOUND' }] });
    expect(inbound.rows.map((r) => r.id).sort()).toEqual([support.id, ai.id].sort());
    expect(inbound.rows.find((r) => r.id === support.id)).toMatchObject({ direction: 'INBOUND', call_purpose: 'inbound_support' });

    const outbound = await callLogsTable({ filters: [{ field: 'direction', op: 'eq', value: 'OUTBOUND' }] });
    expect(outbound.rows.map((r) => r.id)).toEqual([outgoing.id]);
    expect(outbound.rows[0].call_purpose).toBeNull();

    const byPurpose = await callLogsTable({ filters: [{ field: 'call_purpose', op: 'in', values: ['ai_calls'] }] });
    expect(byPurpose.rows.map((r) => r.id)).toEqual([ai.id]);
  });
});

describe('callStats', () => {
  it('totals calls, answers, talk time and cost per carrier, and averages AI latency', async () => {
    await call({ mode: 'AI', provider: 'VOBIZ', cost: { amount: 1, currency: 'INR' } }, { duration_seconds: 60 });
    await call({ mode: 'PORTAL', provider: 'VOBIZ', cost: { amount: 0.5, currency: 'INR' } }, { duration_seconds: 30, status: 'NO_ANSWER' });
    await call({ mode: 'PORTAL' }, { duration_seconds: 10 });
    const logId = new Types.ObjectId();
    await CallEventModel.create([
      { log_id: logId, provider: 'VOBIZ', kind: 'AI_TURN', latency: { stt_ms: 200, llm_first_token_ms: 400, tts_first_audio_ms: 200, total_ms: 800 } },
      { log_id: logId, provider: 'VOBIZ', kind: 'AI_TURN', latency: { stt_ms: 400, llm_first_token_ms: 600, tts_first_audio_ms: 200, total_ms: 1200 } },
      { log_id: logId, provider: 'VOBIZ', kind: 'STATUS', message: 'not a turn' },
    ]);

    const stats = await callStats(7);
    const vobiz = stats.providers.find((p) => p.provider === 'VOBIZ');
    expect(vobiz).toEqual({ provider: 'VOBIZ', calls: 2, answered: 1, failed: 1, ai_calls: 1, talk_seconds: 90, cost: 1.5, currency: 'INR', costed_calls: 2, avg_cost_per_call: 1 });
    expect(stats.providers.find((p) => p.provider === 'TWILIO')).toMatchObject({ calls: 1, cost: 0, currency: '', avg_cost_per_call: null });
    expect(stats.ai_latency).toEqual({ turns: 2, avg_stt_ms: 300, avg_llm_first_token_ms: 500, avg_tts_first_audio_ms: 200, avg_total_ms: 1000, p95_total_ms: 1200 });
  });

  it('answers zeros for a quiet period and clamps the window', async () => {
    const stats = await callStats(9999);
    expect(stats.ai_latency).toEqual({ turns: 0, avg_stt_ms: null, avg_llm_first_token_ms: null, avg_tts_first_audio_ms: null, avg_total_ms: null, p95_total_ms: null });
    expect(new Date(stats.to).getTime() - new Date(stats.from).getTime()).toBe(366 * 86_400_000);
  });
});

describe('vobizAccount', () => {
  it('reads the balance and price tier, flagging a low balance', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('/balance/')
        ? answer(200, { currency: 'INR', balance: '120', available_balance: '90', reserved_funds: '30', low_balance_threshold: '100' })
        : answer(200, { pricing_tier: { rate_per_minute: 0.45, billing_increment_seconds: 60, minimum_duration_seconds: 60 } })
    );
    expect(await vobizAccount()).toMatchObject({ configured: true, balance: 120, available_balance: 90, reserved: 30, low_balance: true, rate_per_minute: 0.45, billing_increment_seconds: 60, error: '' });
  });

  it('explains a missing setup or a refused read without throwing', async () => {
    env = {};
    expect(await vobizAccount()).toMatchObject({ configured: false, missing: ['auth_id', 'auth_token', 'phone_number'], balance: null, error: expect.stringContaining('not configured') });
    env = { ...VOBIZ_ENV };
    fetchMock.mockResolvedValue(answer(401, { message: 'Invalid credentials' }));
    expect(await vobizAccount()).toMatchObject({ balance: null, error: 'Vobiz balance could not be read: Invalid credentials' });
  });
});

describe('vobizCallRecords', () => {
  it('pages Vobiz records and links the ones that are our calls', async () => {
    const ours = await call({ mode: 'AI', provider: 'VOBIZ' }, { external_id: 'uuid-ours' });
    fetchMock.mockResolvedValue(
      answer(200, {
        data: [
          { uuid: 'uuid-ours', billsec: 61.4, duration: 70, total_cost: 0.95, currency: 'INR' },
          { uuid: 'uuid-other', billsec: 0, duration: 20 },
        ],
        pagination: { total: 2 },
        summary: { totalCalls: 2, answeredCalls: 1, total_cost: 0.95, total_billable_seconds: 61.4, total_duration_seconds: 90 },
      })
    );
    const page = await vobizCallRecords({ page: 0, per_page: 500, start_date: '2026-12-01', end_date: '2026-12-02' });
    expect(fetchMock.mock.calls[0][0]).toContain('cdr?page=1&per_page=100&start_date=2026-12-01&end_date=2026-12-02');
    expect(page).toMatchObject({ page: 1, per_page: 100, total: 2, error: '', summary: { total_calls: 2, billable_seconds: 61 } });
    expect(page.rows.map((r) => [r.uuid, r.log_id, r.billsec])).toEqual([
      ['uuid-ours', ours.id, 61],
      ['uuid-other', null, 0],
    ]);
  });

  it('ignores half a date range, and explains a refusal or a missing setup', async () => {
    fetchMock.mockResolvedValueOnce(answer(500, {}));
    const failed = await vobizCallRecords({ start_date: '2026-12-01', end_date: 'yesterday' });
    expect(fetchMock.mock.calls[0][0]).not.toContain('start_date');
    expect(failed).toMatchObject({ rows: [], error: 'Vobiz call records could not be read (HTTP 500)' });
    env = {};
    expect((await vobizCallRecords({})).error).toContain('not configured');
  });

  it('narrows to one caller or callee number', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { data: [] }));
    await vobizCallRecords({ from_number: ' +911 ', to_number: '+912' });
    expect(fetchMock.mock.calls[0][0]).toContain('&from_number=%2B911&to_number=%2B912');
    fetchMock.mockResolvedValueOnce(answer(200, { data: [] }));
    await vobizCallRecords({ from_number: '  ' });
    expect(fetchMock.mock.calls[1][0]).not.toContain('from_number');
  });
});

describe('vobizCallRecord and vobizLiveCallStatus', () => {
  it('reads one call record by its uuid and links it to our log', async () => {
    const ours = await call({ mode: 'PORTAL', provider: 'VOBIZ' }, { external_id: 'c0ffee00-1111' });
    fetchMock.mockResolvedValueOnce(answer(200, { data: { uuid: 'c0ffee00-1111', caller_id_number: '+911', destination_number: '+912', call_direction: 'inbound', billsec: 42, total_cost: 0.4, currency: 'INR' } }));
    const record = await vobizCallRecord(' c0ffee00-1111 ');
    expect(fetchMock.mock.calls[0][0]).toContain('/cdr/c0ffee00-1111');
    expect(record).toMatchObject({ uuid: 'c0ffee00-1111', from: '+911', to: '+912', direction: 'inbound', billsec: 42, total_cost: 0.4, log_id: ours.id });
  });

  it('answers null for a malformed uuid, a missing setup or no record yet', async () => {
    expect(await vobizCallRecord('../balance')).toBeNull();
    fetchMock.mockResolvedValueOnce(answer(404, {}));
    expect(await vobizCallRecord('c0ffee00-2222')).toBeNull();
    env = {};
    expect(await vobizCallRecord('c0ffee00-2222')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reads a live call status, null once it ended or when the uuid is bad', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { call_status: 'in-progress' })).mockResolvedValueOnce(answer(404, {}));
    expect(await vobizLiveCallStatus('c0ffee00-1111')).toBe('in-progress');
    expect(fetchMock.mock.calls[0][0]).toContain('/Call/c0ffee00-1111/?status=live');
    expect(await vobizLiveCallStatus('c0ffee00-1111')).toBeNull();
    expect(await vobizLiveCallStatus('x y')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('who may read the Calls section', () => {
  const Query = crmCallConsoleResolvers.Query;
  const Mutation = crmCallConsoleResolvers.Mutation;

  it('lets communications and CRM managers in, and nobody else', async () => {
    await expect(Query.crmCallStats({}, { days: 7 }, makeContext({ roles: ['COMMUNICATIONS_MANAGER'] }))).resolves.toHaveProperty('providers');
    await expect(Query.crmCallLogsTable({}, { provider: 'nope' }, makeContext({ roles: ['CRM_MANAGER'] }))).resolves.toHaveProperty('rows');
    await expect(Query.crmCallEventsTable({}, {}, makeContext({ roles: ['SUPER_ADMIN'] }))).resolves.toHaveProperty('rows');
    await expect(Query.crmCallEvents({}, { log_id: 'bad' }, makeContext({ roles: ['SUPER_ADMIN'] }))).resolves.toEqual([]);
    await expect(Query.vobizCallRecord({}, { call_uuid: 'bad uuid' }, makeContext({ roles: ['CRM_MANAGER'] }))).resolves.toBeNull();
    await expect(Query.vobizLiveCallStatus({}, { call_uuid: 'bad uuid' }, makeContext({ roles: ['CRM_MANAGER'] }))).resolves.toBeNull();
    for (const read of [
      () => Query.crmCallStats({}, {}, makeContext({ roles: ['USER'] })),
      () => Query.vobizAccount({}, {}, makeContext({ roles: ['SUPPORT_USER'] })),
      () => Query.vobizCallRecords({}, {}, makeContext({ roles: ['MARKETING_MANAGER'] })),
      () => Query.vobizCallRecord({}, { call_uuid: 'c0ffee00-1111' }, makeContext({ roles: ['USER'] })),
      () => Query.vobizLiveCallStatus({}, { call_uuid: 'c0ffee00-1111' }, makeContext({ roles: ['USER'] })),
    ]) {
      await expect(Promise.resolve().then(read)).rejects.toThrow(/access denied/i);
    }
  });

  it('re-reads the cost of a Vobiz call only', async () => {
    const admin = makeContext({ roles: ['SUPER_ADMIN'] });
    const vobiz = await call({ mode: 'AI', provider: 'VOBIZ' }, { external_id: 'uuid-1' });
    fetchMock.mockResolvedValue(answer(200, { data: { uuid: 'uuid-1', billsec: 30, total_cost: 0.5, currency: 'INR' } }));
    const refreshed = await Mutation.refreshCrmCallCost({}, { log_id: vobiz.id }, admin);
    expect(refreshed).toMatchObject({ cost_amount: 0.5, cost_currency: 'INR', billed_seconds: 30 });

    const twilio = await call({ mode: 'PORTAL' });
    await expect(Mutation.refreshCrmCallCost({}, { log_id: twilio.id }, admin)).rejects.toThrow(/Only Vobiz calls/);
    await expect(Mutation.refreshCrmCallCost({}, { log_id: new Types.ObjectId().toString() }, admin)).rejects.toThrow(/Call not found/);
  });
});

describe('a private recording on the call log', () => {
  const field = communicationLogResolvers.CommunicationLog.recording_url;

  it('is handed out as a short-lived signed link; other recordings are returned as stored', async () => {
    const signed = await field({ recording_url: 'https://server.test/upload/private/x.mp3', recording_file_id: 'vps-private:x.mp3' });
    expect(signed).toMatch(/\/upload\/private\/x\.mp3\?token=/);
    expect(await field({ recording_url: 'https://api.twilio.com/r.mp3', recording_file_id: null })).toBe('https://api.twilio.com/r.mp3');
    expect(await field({})).toBeNull();
  });
});
