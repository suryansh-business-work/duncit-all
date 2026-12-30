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
  createVpaValidation,
  isPayoutConfigured,
  payoutSetupGaps,
  fetchFundAccountValidation,
  findPayoutsByReference,
  VALIDATION_AMOUNT_PAISE,
} from '../../razorpayX.gateway';

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const created = { id: 'fav_1', status: 'created', results: { account_status: null, registered_name: null } };

beforeEach(() => {
  fetchMock.mockReset();
  envValue.mockResolvedValue('7878780080316316');
});

describe('findPayoutsByReference', () => {
  it('asks for the payouts of our account under one reference, and trusts only those that carry it', async () => {
    const mine = { id: 'pout_1', status: 'processed', utr: 'UTR1', reference_id: 'wd_1' };
    fetchMock.mockResolvedValue(reply(200, { items: [mine, { ...mine, id: 'pout_2', reference_id: 'wd_2' }, { ...mine, id: '' }] }));
    await expect(findPayoutsByReference('wd_1')).resolves.toEqual([{ id: 'pout_1', status: 'processed', utr: 'UTR1', failure_reason: '', reference_id: 'wd_1' }]);
    const [, url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.razorpay.com/v1/payouts?account_number=7878780080316316&reference_id=wd_1&count=100');
    expect(init.method).toBe('GET');
  });

  it('answers none when Razorpay lists nothing', async () => {
    fetchMock.mockResolvedValue(reply(200, {}));
    await expect(findPayoutsByReference('wd_1')).resolves.toEqual([]);
  });

  it('never takes a refusal for "there is none"', async () => {
    fetchMock.mockResolvedValue(reply(503, {}));
    await expect(findPayoutsByReference('wd_1')).rejects.toMatchObject({ extensions: { code: 'BAD_GATEWAY' } });
  });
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

describe('createVpaValidation', () => {
  const args = { name: 'Asha Rao', upiId: 'asha@okicici', contactReference: 'kyc:u1', reference: 'kyc:a1', idempotencyKey: 'kyc-a1' };

  it("sends Razorpay's VPA body — source account, pennydrop, no amount — and reads back the ids it made", async () => {
    fetchMock.mockResolvedValue(
      reply(200, {
        id: 'fav_9',
        status: 'completed',
        validation_results: { account_status: 'active', registered_name: 'ASHA RAO' },
        fund_account: { id: 'fa_9', contact_id: 'cont_9' },
      })
    );
    const result = await createVpaValidation(args);

    expect(result).toEqual({
      validation: { id: 'fav_9', status: 'completed', account_status: 'active', registered_name: 'ASHA RAO', failure_reason: '' },
      fundAccountId: 'fa_9',
      contactId: 'cont_9',
    });
    const [, url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.razorpay.com/v1/fund_accounts/validations');
    expect(init.headers['X-Payout-Idempotency']).toBe('kyc-a1');
    const body = JSON.parse(init.body);
    expect(body).toEqual({
      source_account_number: '7878780080316316',
      validation_type: 'pennydrop',
      reference_id: 'kyc:a1',
      notes: { reference: 'kyc:a1' },
      fund_account: {
        account_type: 'vpa',
        vpa: { address: 'asha@okicici' },
        contact: { name: 'Asha Rao', type: 'vendor', reference_id: 'kyc:u1' },
      },
    });
    expect(body.amount).toBeUndefined();
  });

  it('takes the contact id from a nested contact, and leaves ids blank when Razorpay sends none', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'fav_1', status: 'created', fund_account: { id: 'fa_1', contact: { id: 'cont_1' } } }));
    expect(await createVpaValidation(args)).toMatchObject({ fundAccountId: 'fa_1', contactId: 'cont_1' });
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'fav_2', status: 'created' }));
    expect(await createVpaValidation(args)).toMatchObject({ fundAccountId: '', contactId: '' });
  });

  it('refuses before calling Razorpay without the RazorpayX account, and fails an answer with no id', async () => {
    envValue.mockResolvedValue('');
    await expect(createVpaValidation(args)).rejects.toMatchObject({ extensions: { code: 'BAD_REQUEST' } });
    expect(fetchMock).not.toHaveBeenCalled();
    envValue.mockResolvedValue('7878780080316316');
    fetchMock.mockResolvedValue(reply(200, { status: 'created' }));
    await expect(createVpaValidation(args)).rejects.toMatchObject({ extensions: { code: 'BAD_GATEWAY' } });
  });
});

describe('payoutSetupGaps', () => {
  it('names the RazorpayX account number when it is blank, and nothing when all is set', async () => {
    envValue.mockResolvedValue('  ');
    expect(await payoutSetupGaps()).toEqual(['RAZORPAYX_ACCOUNT_NUMBER']);
    expect(await isPayoutConfigured()).toBe(false);
    envValue.mockResolvedValue('7878780080316316');
    expect(await payoutSetupGaps()).toEqual([]);
    expect(await isPayoutConfigured()).toBe(true);
  });
});
