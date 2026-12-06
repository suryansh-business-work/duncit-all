import { clearSandboxTokens, sandboxAdapter } from '../../kycVendor/sandbox.adapter';
import { cashfreeAdapter, cashfreeDob } from '../../kycVendor/cashfree.adapter';
import { surepassAdapter, surepassBase } from '../../kycVendor/surepass.adapter';
import { KYC_TIMEOUT_MS, pick, pickText, vendorMessage } from '../../kycVendor/kycVendor.http';
import { KycVendorError, isKycVendor, type KycVendorConfig } from '../../kycVendor/kycVendor.types';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const fetchMock = jest.spyOn(globalThis, 'fetch');
/** Every request sent: url, headers and parsed body. */
const sent = () =>
  fetchMock.mock.calls.map(([url, init]) => ({
    url: String(url),
    headers: (init?.headers ?? {}) as Record<string, string>,
    body: JSON.parse(String(init?.body ?? '{}')),
  }));

const sandboxCfg = (patch: Partial<KycVendorConfig> = {}): KycVendorConfig => ({ api_key: 'key_test_1', api_secret: 'secret_1', test_mode: 'true', ...patch });
const cashfreeCfg = (patch: Partial<KycVendorConfig> = {}): KycVendorConfig => ({ client_id: 'cf_id', client_secret: 'cf_secret', test_mode: 'true', ...patch });
const surepassCfg = (patch: Partial<KycVendorConfig> = {}): KycVendorConfig => ({ api_token: 'sp_token', test_mode: 'false', api_url: '', ...patch });

const PAN = { pan: 'ABCDE1234F', name: 'Asha Rao', dob: new Date('1994-03-09T00:00:00.000Z') };
const auth = () => json(200, { code: 200, data: { access_token: 'tok_1' } });

beforeEach(() => {
  fetchMock.mockReset();
  clearSandboxTokens();
});

afterAll(() => fetchMock.mockRestore());

const refusal = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error('expected a refusal');
};

describe('kycVendor.http readers', () => {
  it('reads nested values and turns numeric ids into text', () => {
    const body = { data: { reference_id: 1234, name: '  Asha  ', nested: null } };
    expect(pick(body, 'data.reference_id')).toBe(1234);
    expect(pick(body, 'data.nested.deeper')).toBeUndefined();
    expect(pickText(body, 'data.reference_id')).toBe('1234');
    expect(pickText(body, 'data.name')).toBe('Asha');
    expect(pickText(body, 'data.missing')).toBe('');
    expect(pickText({ n: Number.NaN }, 'n')).toBe('');
  });

  it('prefers the vendor message, falls back otherwise, and trims long ones', () => {
    expect(vendorMessage({ data: { message: 'Invalid Aadhaar Card' } }, 'x')).toBe('Invalid Aadhaar Card');
    expect(vendorMessage({ message: 'Bad PAN' }, 'x')).toBe('Bad PAN');
    expect(vendorMessage({}, 'fallback')).toBe('fallback');
    expect(vendorMessage({ error: 'e'.repeat(400) }, 'x')).toHaveLength(300);
  });

  it('reads a JSON body that is not an object as empty, keeping the status', async () => {
    fetchMock.mockResolvedValueOnce(new Response('null', { status: 200 }));
    fetchMock.mockResolvedValueOnce(json(200, { success: true, data: { full_name: 'Asha' } }));
    await expect(surepassAdapter.verifyPan(surepassCfg(), PAN)).resolves.toEqual({ outcome: 'INVALID', reason: 'Surepass found no valid PAN with this number' });
  });

  it('reports an aborted request as a timeout', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    expect((await refusal(surepassAdapter.verifyPan(surepassCfg(), PAN))).message).toBe('Surepass did not answer within 15s');
  });

  it('treats a config with the keys absent altogether as not configured', async () => {
    const bare = { test_mode: 'false' } as KycVendorConfig;
    expect((await refusal(sandboxAdapter.verifyPan(bare, PAN))).message).toContain('API key and secret are not set');
    expect((await refusal(cashfreeAdapter.verifyPan(bare, PAN))).message).toContain('client ID and secret are not set');
    expect((await refusal(surepassAdapter.verifyPan(bare, PAN))).message).toContain('API token is not set');
    expect(surepassBase(bare)).toBe('https://kyc-api.surepass.io/api/v1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('knows its vendors', () => {
    expect(isKycVendor('SANDBOX')).toBe(true);
    expect(isKycVendor('NONE')).toBe(false);
    expect(KYC_TIMEOUT_MS).toBe(15_000);
  });
});

describe('Sandbox adapter', () => {
  it('authenticates once, then searches the PAN with the raw token and the test host', async () => {
    fetchMock.mockResolvedValueOnce(auth());
    fetchMock.mockResolvedValueOnce(json(200, { data: { status: 'valid', full_name: 'ASHA RAO' } }));
    fetchMock.mockResolvedValueOnce(json(200, { data: { status: 'valid', name_pan_card: 'ASHA RAO' } }));

    await expect(sandboxAdapter.verifyPan(sandboxCfg(), PAN)).resolves.toEqual({ outcome: 'VALID', registered_name: 'ASHA RAO', name_matched: null });
    await expect(sandboxAdapter.verifyPan(sandboxCfg(), PAN)).resolves.toMatchObject({ registered_name: 'ASHA RAO' });

    const [login, search, again] = sent();
    expect(login.url).toBe('https://test-api.sandbox.co.in/authenticate');
    expect(login.headers).toMatchObject({ 'x-api-key': 'key_test_1', 'x-api-secret': 'secret_1' });
    expect(search.url).toBe('https://test-api.sandbox.co.in/kyc/pan/search');
    expect(search.headers).toMatchObject({ authorization: 'tok_1', 'x-api-key': 'key_test_1' });
    expect(search.body).toMatchObject({ '@entity': 'in.co.sandbox.kyc.pan_search.request', pan: 'ABCDE1234F', consent: 'Y' });
    expect(search.body.reason.length).toBeGreaterThanOrEqual(20);
    expect(again.url).toContain('/kyc/pan/search'); // no second login
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('uses the live host outside test mode and reports an invalid PAN with the vendor reason', async () => {
    fetchMock.mockResolvedValueOnce(auth());
    fetchMock.mockResolvedValueOnce(json(200, { data: { status: 'invalid', message: 'PAN does not exist' } }));
    await expect(sandboxAdapter.verifyPan(sandboxCfg({ test_mode: 'false' }), PAN)).resolves.toEqual({ outcome: 'INVALID', reason: 'PAN does not exist' });
    expect(sent()[0].url).toBe('https://api.sandbox.co.in/authenticate');
  });

  it('returns a valid PAN without a name as no name', async () => {
    fetchMock.mockResolvedValueOnce(auth());
    fetchMock.mockResolvedValueOnce(json(200, { data: { status: 'VALID' } }));
    await expect(sandboxAdapter.verifyPan(sandboxCfg(), PAN)).resolves.toEqual({ outcome: 'VALID', registered_name: null, name_matched: null });
  });

  it('refuses without keys, and when no token comes back', async () => {
    expect(await refusal(sandboxAdapter.verifyPan(sandboxCfg({ api_secret: ' ' }), PAN))).toBeInstanceOf(KycVendorError);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(json(200, { message: 'Invalid API key' }));
    const error = await refusal(sandboxAdapter.verifyPan(sandboxCfg(), PAN));
    expect(error).toBeInstanceOf(KycVendorError);
    expect(error.message).toBe('Sandbox gave no access token: Invalid API key');
  });

  it('sends an Aadhaar OTP and returns the reference as text', async () => {
    fetchMock.mockResolvedValueOnce(auth());
    fetchMock.mockResolvedValueOnce(json(200, { data: { reference_id: 98765, message: 'OTP sent successfully' } }));
    await expect(sandboxAdapter.aadhaarOtp?.request(sandboxCfg(), '499118665246')).resolves.toEqual({ outcome: 'SENT', reference_id: '98765' });
    expect(sent()[1].body).toMatchObject({ '@entity': 'in.co.sandbox.kyc.aadhaar.okyc.otp.request', aadhaar_number: '499118665246', consent: 'Y' });
  });

  it('treats a 200 with only a message as an invalid Aadhaar', async () => {
    fetchMock.mockResolvedValueOnce(auth());
    fetchMock.mockResolvedValueOnce(json(200, { data: { message: 'Invalid Aadhaar Card' } }));
    await expect(sandboxAdapter.aadhaarOtp?.request(sandboxCfg(), '499118665246')).resolves.toEqual({ outcome: 'INVALID', reason: 'Invalid Aadhaar Card' });
  });

  it('verifies the OTP: VALID with a name approves, anything else is a wrong OTP', async () => {
    fetchMock.mockResolvedValueOnce(auth());
    fetchMock.mockResolvedValueOnce(json(200, { data: { status: 'VALID', name: 'Asha Rao' } }));
    fetchMock.mockResolvedValueOnce(json(200, { data: { message: 'Invalid OTP' } }));
    fetchMock.mockResolvedValueOnce(json(200, { data: { status: 'VALID' } }));
    await expect(sandboxAdapter.aadhaarOtp?.verify(sandboxCfg(), '98765', '123456')).resolves.toEqual({ outcome: 'VALID', registered_name: 'Asha Rao' });
    expect(sent()[1].body).toEqual({ '@entity': 'in.co.sandbox.kyc.aadhaar.okyc.request', reference_id: '98765', otp: '123456' });
    await expect(sandboxAdapter.aadhaarOtp?.verify(sandboxCfg(), '98765', '000000')).resolves.toEqual({ outcome: 'WRONG_OTP', reason: 'Invalid OTP' });
    await expect(sandboxAdapter.aadhaarOtp?.verify(sandboxCfg(), '98765', '000000')).resolves.toEqual({
      outcome: 'WRONG_OTP',
      reason: 'The OTP is wrong or has expired',
    });
  });

  it('turns refused keys, a 5xx, a timeout and a dropped connection into vendor errors', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { message: 'Unauthorized' }));
    expect((await refusal(sandboxAdapter.verifyPan(sandboxCfg(), PAN))).message).toContain('refused the API keys (HTTP 401)');

    fetchMock.mockResolvedValueOnce(new Response('<html>bad gateway</html>', { status: 502 }));
    expect((await refusal(sandboxAdapter.verifyPan(sandboxCfg(), PAN))).message).toBe('Sandbox had an error (HTTP 502)');

    fetchMock.mockRejectedValueOnce(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
    expect((await refusal(sandboxAdapter.verifyPan(sandboxCfg(), PAN))).message).toBe('Sandbox did not answer within 15s');

    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    const dropped = await refusal(sandboxAdapter.verifyPan(sandboxCfg(), PAN));
    expect(dropped).toBeInstanceOf(KycVendorError);
    expect(dropped.message).toBe('Sandbox could not be reached');
  });
});

describe('Cashfree adapter (PAN Lite)', () => {
  it('sends the PAN, profile name and birth date, and reads the name verdict', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { status: 'VALID', registered_name: 'ASHA RAO', name_match: 'Y' }));
    await expect(cashfreeAdapter.verifyPan(cashfreeCfg(), PAN)).resolves.toEqual({ outcome: 'VALID', registered_name: 'ASHA RAO', name_matched: true });
    const [call] = sent();
    expect(call.url).toBe('https://sandbox.cashfree.com/verification/pan-lite');
    expect(call.headers).toMatchObject({ 'x-client-id': 'cf_id', 'x-client-secret': 'cf_secret' });
    expect(call.body).toMatchObject({ pan: 'ABCDE1234F', name: 'Asha Rao', dob: '1994-03-09' });
    expect(call.body.verification_id).toMatch(/^[\w-]{1,50}$/);
  });

  it('reads N as a mismatch and a missing verdict as none, on the live host', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { status: 'VALID', name: 'A RAO', name_match: 'N' }));
    fetchMock.mockResolvedValueOnce(json(200, { status: 'VALID' }));
    await expect(cashfreeAdapter.verifyPan(cashfreeCfg({ test_mode: 'false' }), PAN)).resolves.toEqual({ outcome: 'VALID', registered_name: 'A RAO', name_matched: false });
    await expect(cashfreeAdapter.verifyPan(cashfreeCfg(), PAN)).resolves.toEqual({ outcome: 'VALID', registered_name: null, name_matched: null });
    expect(sent()[0].url).toBe('https://api.cashfree.com/verification/pan-lite');
  });

  it('reports an invalid PAN', async () => {
    fetchMock.mockResolvedValueOnce(json(422, { message: 'Invalid PAN' }));
    await expect(cashfreeAdapter.verifyPan(cashfreeCfg(), PAN)).resolves.toEqual({ outcome: 'INVALID', reason: 'Invalid PAN' });
  });

  it('refuses without keys, a birth date or a name — before calling Cashfree', async () => {
    expect((await refusal(cashfreeAdapter.verifyPan(cashfreeCfg({ client_secret: '' }), PAN))).message).toContain('client ID and secret');
    expect((await refusal(cashfreeAdapter.verifyPan(cashfreeCfg(), { ...PAN, dob: null }))).message).toContain('date of birth');
    expect((await refusal(cashfreeAdapter.verifyPan(cashfreeCfg(), { ...PAN, name: '  ' }))).message).toContain('needs a name');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('has no Aadhaar OTP flow (discontinued by Cashfree)', () => {
    expect(cashfreeAdapter.aadhaarOtp).toBeUndefined();
    expect(cashfreeDob(new Date('2001-12-31T00:00:00.000Z'))).toBe('2001-12-31');
  });
});

describe('Surepass adapter', () => {
  it('builds the API root from test mode, live mode or an https override', () => {
    expect(surepassBase(surepassCfg({ test_mode: 'true' }))).toBe('https://sandbox.surepass.io/api/v1');
    expect(surepassBase(surepassCfg())).toBe('https://kyc-api.surepass.io/api/v1');
    expect(surepassBase(surepassCfg({ api_url: 'https://kyc.example.in/' }))).toBe('https://kyc.example.in/api/v1');
    expect(surepassBase(surepassCfg({ api_url: 'https://kyc.example.in/api/v1' }))).toBe('https://kyc.example.in/api/v1');
    expect(() => surepassBase(surepassCfg({ api_url: 'http://kyc.example.in' }))).toThrow(KycVendorError);
  });

  it('checks a PAN with the bearer token', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { success: true, data: { full_name: 'ASHA RAO' } }));
    await expect(surepassAdapter.verifyPan(surepassCfg(), PAN)).resolves.toEqual({ outcome: 'VALID', registered_name: 'ASHA RAO', name_matched: null });
    expect(sent()[0]).toMatchObject({ url: 'https://kyc-api.surepass.io/api/v1/pan/pan', headers: { authorization: 'Bearer sp_token' }, body: { id_number: 'ABCDE1234F' } });
  });

  it('reads success false, or a 4xx, as an invalid PAN, and a nameless success as no name', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { success: false, message: 'Invalid PAN' }));
    fetchMock.mockResolvedValueOnce(json(422, { success: true, message: 'Verification failed' }));
    fetchMock.mockResolvedValueOnce(json(200, { success: true, data: {} }));
    await expect(surepassAdapter.verifyPan(surepassCfg(), PAN)).resolves.toEqual({ outcome: 'INVALID', reason: 'Invalid PAN' });
    await expect(surepassAdapter.verifyPan(surepassCfg(), PAN)).resolves.toEqual({ outcome: 'INVALID', reason: 'Verification failed' });
    await expect(surepassAdapter.verifyPan(surepassCfg(), PAN)).resolves.toEqual({ outcome: 'VALID', registered_name: null, name_matched: null });
  });

  it('runs the Aadhaar OTP: client_id out, client_id back', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { success: true, data: { client_id: 'aadhaar_v2_abc', otp_sent: true } }));
    fetchMock.mockResolvedValueOnce(json(200, { success: true, data: { full_name: 'Asha Rao' } }));
    await expect(surepassAdapter.aadhaarOtp?.request(surepassCfg(), '499118665246')).resolves.toEqual({ outcome: 'SENT', reference_id: 'aadhaar_v2_abc' });
    await expect(surepassAdapter.aadhaarOtp?.verify(surepassCfg(), 'aadhaar_v2_abc', '123456')).resolves.toEqual({ outcome: 'VALID', registered_name: 'Asha Rao' });
    expect(sent().map((c) => [c.url, c.body])).toEqual([
      ['https://kyc-api.surepass.io/api/v1/aadhaar-v2/generate-otp', { id_number: '499118665246' }],
      ['https://kyc-api.surepass.io/api/v1/aadhaar-v2/submit-otp', { client_id: 'aadhaar_v2_abc', otp: '123456' }],
    ]);
  });

  it('reports an Aadhaar without OTP and a wrong OTP', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { success: true, data: {} }));
    fetchMock.mockResolvedValueOnce(json(422, { success: false, message: 'Invalid OTP' }));
    await expect(surepassAdapter.aadhaarOtp?.request(surepassCfg(), '499118665246')).resolves.toEqual({
      outcome: 'INVALID',
      reason: 'Surepass could not send an OTP for this Aadhaar',
    });
    await expect(surepassAdapter.aadhaarOtp?.verify(surepassCfg(), 'x', '000000')).resolves.toEqual({ outcome: 'WRONG_OTP', reason: 'Invalid OTP' });
  });

  it('refuses without a token', async () => {
    expect((await refusal(surepassAdapter.verifyPan(surepassCfg({ api_token: '' }), PAN))).message).toContain('API token is not set');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
