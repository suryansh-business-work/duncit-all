const fetchMock = jest.fn();
const envValue = jest.fn();

jest.mock('@utils/outboundFetch', () => ({ outboundFetch: (...a: unknown[]) => fetchMock(...a) }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: (...a: unknown[]) => envValue(...a) }));
jest.mock('@modules/finance/payment/razorpay.gateway', () => ({
  getRazorpayKeys: async () => ({ keyId: 'rzp_test_key', keySecret: 'secret' }),
}));
jest.mock('@modules/platform/envEntry/envEntry.model', () => ({ EnvEntryModel: {} }));

import {
  createFundAccountValidation,
  fetchFundAccountValidation,
  VALIDATION_AMOUNT_PAISE,
} from '../../razorpayX.gateway';

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const created = { id: 'fav_1', status: 'created', results: { account_status: null, registered_name: null } };

beforeEach(() => {
  fetchMock.mockReset();
  envValue.mockResolvedValue('7878780080316316');
});

describe('createFundAccountValidation', () => {
  it('asks RazorpayX to deposit ₹1 from our account, once per idempotency key', async () => {
    fetchMock.mockResolvedValue(reply(200, created));
    const result = await createFundAccountValidation({ fundAccountId: 'fa_1', reference: 'kyc:abc', idempotencyKey: 'kyc-abc' });

    expect(result).toEqual({ id: 'fav_1', status: 'created', account_status: '', registered_name: '', failure_reason: '' });
    const [label, url, init] = fetchMock.mock.calls[0];
    expect(label).toBe('RazorpayX');
    expect(url).toBe('https://api.razorpay.com/v1/fund_accounts/validations');
    expect(init.method).toBe('POST');
    expect(init.headers['X-Payout-Idempotency']).toBe('kyc-abc');
    expect(init.headers.Authorization).toBe('Basic ' + Buffer.from('rzp_test_key:secret').toString('base64'));
    expect(JSON.parse(init.body)).toEqual({
      account_number: '7878780080316316',
      fund_account: { id: 'fa_1' },
      amount: VALIDATION_AMOUNT_PAISE,
      currency: 'INR',
      notes: { reference: 'kyc:abc' },
    });
    expect(VALIDATION_AMOUNT_PAISE).toBe(100);
  });

  it('refuses before calling Razorpay when the RazorpayX account is not set up', async () => {
    envValue.mockResolvedValue('  ');
    await expect(createFundAccountValidation({ fundAccountId: 'fa_1', reference: 'r', idempotencyKey: 'k' })).rejects.toMatchObject({
      extensions: { code: 'BAD_REQUEST' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("carries Razorpay's own reason when it refuses the request", async () => {
    fetchMock.mockResolvedValue(reply(400, { error: { description: 'Fund account is inactive' } }));
    await expect(createFundAccountValidation({ fundAccountId: 'fa_1', reference: 'r', idempotencyKey: 'k' })).rejects.toMatchObject({
      message: 'RazorpayX rejected the request: Fund account is inactive',
      extensions: { code: 'BAD_REQUEST', razorpay_status: 400 },
    });
  });

  it('treats an answer without an id as a gateway failure', async () => {
    fetchMock.mockResolvedValue(reply(200, { status: 'created' }));
    await expect(createFundAccountValidation({ fundAccountId: 'fa_1', reference: 'r', idempotencyKey: 'k' })).rejects.toMatchObject({
      extensions: { code: 'BAD_GATEWAY' },
    });
  });
});

describe('fetchFundAccountValidation', () => {
  it('reads the current answer by id, escaping the id into the path', async () => {
    fetchMock.mockResolvedValue(
      reply(200, { id: 'fav_1', status: 'completed', results: { account_status: 'active', registered_name: 'ASHA RAO' } })
    );
    expect(await fetchFundAccountValidation('fav_1/../x')).toEqual({
      id: 'fav_1',
      status: 'completed',
      account_status: 'active',
      registered_name: 'ASHA RAO',
      failure_reason: '',
    });
    const [, url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.razorpay.com/v1/fund_accounts/validations/fav_1%2F..%2Fx');
    expect(init.method).toBe('GET');
    expect(init.headers['X-Payout-Idempotency']).toBeUndefined();
  });
});
