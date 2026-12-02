/**
 * The Vobiz REST calls: the exact paths and headers Vobiz requires (case
 * sensitive, trailing slashes, X-Auth-* headers), how its answers become the
 * CRM's numbers, and that a refusal is a result rather than an exception.
 */
import { accountPath, num, text, vobizError, vobizRequest } from '../../vobiz/vobiz.client';
import { hangupVobizCall, placeVobizCall, toCdr, vobizBalance, vobizCdr, vobizCdrPage, vobizLiveStatus, vobizPricing } from '../../vobiz/vobiz.api';

const auth = { authId: 'MA_TEST1', authToken: 'tok', apiBase: 'https://api.vobiz.test/' };
const fetchMock = jest.fn();
global.fetch = fetchMock as unknown as typeof fetch;

const answer = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body)),
});

beforeEach(() => fetchMock.mockReset());

describe('vobizRequest', () => {
  it('sends the auth headers and JSON to the versioned path', async () => {
    fetchMock.mockResolvedValue(answer(200, { ok: 1 }));
    const res = await vobizRequest(auth, '/x', { json: { a: 1 } });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.vobiz.test/api/v1/x');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'X-Auth-ID': 'MA_TEST1', 'X-Auth-Token': 'tok', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ a: 1 });
    expect(res).toEqual({ ok: true, status: 200, data: { ok: 1 } });
  });

  it('reads a 204 as an empty answer and non-JSON as a message', async () => {
    fetchMock.mockResolvedValueOnce(answer(204, undefined));
    expect((await vobizRequest(auth, '/y', { method: 'DELETE' })).data).toEqual({});
    fetchMock.mockResolvedValueOnce(answer(502, 'Bad gateway'));
    expect(await vobizRequest(auth, '/y')).toEqual({ ok: false, status: 502, data: { message: 'Bad gateway' } });
  });

  it('builds account paths and reads Vobiz values', () => {
    expect(accountPath(auth, '/Call/')).toBe('/Account/MA_TEST1/Call/');
    expect(num('1.25')).toBe(1.25);
    expect(num('x')).toBeNull();
    expect(text(3)).toBe('3');
    expect(text(null)).toBe('');
    expect(vobizError({ ok: false, status: 402, data: { error: 'Insufficient balance' } }, 'Refused')).toBe('Refused: Insufficient balance');
    expect(vobizError({ ok: false, status: 500, data: {} }, 'Refused')).toBe('Refused (HTTP 500)');
  });
});

describe('placeVobizCall', () => {
  const input = { from: '+918000000000', to: '+919800000000', answerUrl: 'a', ringUrl: 'r', hangupUrl: 'h', timeLimit: 3600 };

  it('posts to Call/ with every callback and returns the call uuid', async () => {
    fetchMock.mockResolvedValue(answer(201, { api_id: 'x', message: 'Call fired', request_uuid: 'uuid-1' }));
    expect(await placeVobizCall(auth, input)).toEqual({ ok: true, callUuid: 'uuid-1' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.vobiz.test/api/v1/Account/MA_TEST1/Call/');
    expect(JSON.parse(init.body)).toEqual({
      from: input.from,
      to: input.to,
      answer_url: 'a',
      answer_method: 'POST',
      ring_url: 'r',
      ring_method: 'POST',
      hangup_url: 'h',
      hangup_method: 'POST',
      time_limit: 3600,
    });
  });

  it('reports a refusal with Vobiz’s reason', async () => {
    fetchMock.mockResolvedValue(answer(402, { error: 'Out of credits' }));
    expect(await placeVobizCall(auth, input)).toEqual({ ok: false, message: 'Vobiz refused the call: Out of credits', status: 402 });
  });
});

describe('call control and records', () => {
  it('treats an already-ended call as ended', async () => {
    fetchMock.mockResolvedValueOnce(answer(404, {}));
    expect(await hangupVobizCall(auth, 'u1')).toEqual({ ok: true, message: 'Call ended' });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.vobiz.test/api/v1/Account/MA_TEST1/Call/u1/');
    fetchMock.mockResolvedValueOnce(answer(500, {}));
    expect((await hangupVobizCall(auth, 'u1')).ok).toBe(false);
  });

  it('reads the live status, null once the call is not live', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { call_status: 'in-progress' }));
    expect(await vobizLiveStatus(auth, 'u1')).toBe('in-progress');
    expect(fetchMock.mock.calls[0][0]).toContain('/Call/u1/?status=live');
    fetchMock.mockResolvedValueOnce(answer(404, {}));
    expect(await vobizLiveStatus(auth, 'u1')).toBeNull();
  });

  it('turns a CDR into the cost facts, streaming included', async () => {
    const raw = { uuid: 'u1', caller_id_number: '+91800', destination_number: '+91980', billsec: 61, duration: 70, total_cost: 0.95, cost: 0.6, streaming_cost: 0.35, currency: 'INR', hangup_cause_name: 'Normal Hangup', answer_time: '2026-12-02 10:00:00' };
    fetchMock.mockResolvedValueOnce(answer(200, { data: raw, success: true }));
    const cdr = await vobizCdr(auth, 'u1');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.vobiz.test/api/v1/Account/MA_TEST1/cdr/u1');
    expect(cdr).toMatchObject({ uuid: 'u1', billsec: 61, totalCost: 0.95, streamingCost: 0.35, currency: 'INR', hangupCause: 'Normal Hangup', answeredAt: '2026-12-02 10:00:00' });
    expect(toCdr({ cost: '0.4' }).totalCost).toBe(0.4);
    fetchMock.mockResolvedValueOnce(answer(404, { success: false }));
    expect(await vobizCdr(auth, 'u2')).toBeNull();
  });

  it('pages CDRs with both dates or neither, capping per_page at 100', async () => {
    fetchMock.mockResolvedValue(answer(200, { data: [{ uuid: 'a' }], pagination: { total: 41 }, summary: { totalCalls: 41, answeredCalls: 30, total_cost: 12.5, total_billable_seconds: 900, total_duration_seconds: 1000 } }));
    const res = await vobizCdrPage(auth, { page: 2, perPage: 500, startDate: '2026-12-01', endDate: null });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.vobiz.test/api/v1/Account/MA_TEST1/cdr?page=2&per_page=100');
    expect(res).toMatchObject({ ok: true, page: { total: 41, summary: { totalCalls: 41, totalCost: 12.5, billableSeconds: 900 } } });
    await vobizCdrPage(auth, { page: 1, perPage: 20, startDate: '2026-12-01', endDate: '2026-12-02' });
    expect(fetchMock.mock.calls[1][0]).toContain('start_date=2026-12-01&end_date=2026-12-02');
  });

  it('reads the balance and price tier', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { currency: 'INR', balance: '500.00', available_balance: '480.50', reserved_funds: '19.50', low_balance_threshold: '100', is_postpaid: false }));
    const balance = await vobizBalance(auth, 'INR');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.vobiz.test/api/v1/Account/MA_TEST1/balance/INR');
    expect(balance).toEqual({ ok: true, balance: expect.objectContaining({ balance: 500, available: 480.5, reserved: 19.5, lowBalanceThreshold: 100, postpaid: false }) });
    fetchMock.mockResolvedValueOnce(answer(401, { message: 'bad auth' }));
    expect(await vobizBalance(auth, 'INR')).toMatchObject({ ok: false, status: 401 });
    fetchMock.mockResolvedValueOnce(answer(200, { pricing_tier: { currency: 'INR', rate_per_minute: 0.45, billing_increment_seconds: 60, minimum_duration_seconds: 60 } }));
    expect(await vobizPricing(auth)).toEqual({ ratePerMinute: 0.45, billingIncrementSeconds: 60, minimumDurationSeconds: 60, currency: 'INR' });
    fetchMock.mockResolvedValueOnce(answer(500, {}));
    expect(await vobizPricing(auth)).toBeNull();
  });
});
