import { bankVerdict } from '../../verification.bank';
import { validationSummaryOf } from '@modules/finance/payout/razorpayX.gateway';
import { validationEventOf } from '@modules/finance/payout/payout.webhook';

const summary = (patch: Partial<ReturnType<typeof validationSummaryOf>>) => ({
  id: 'fav_1',
  status: 'completed',
  account_status: 'active',
  registered_name: 'ASHA RAO',
  failure_reason: '',
  ...patch,
});

describe('bankVerdict', () => {
  it('approves a confirmed account whose bank-held name matches', () => {
    expect(bankVerdict(summary({}), 'Asha Rao')).toEqual({ status: 'APPROVED', state: 'MATCHED', reason: '' });
  });

  it('sends a confirmed account under another name to an admin', () => {
    expect(bankVerdict(summary({ registered_name: 'VIKRAM SETH' }), 'Asha Rao')).toEqual({ status: 'PENDING', state: 'MISMATCH', reason: '' });
  });

  it('rejects an account the bank says is not active', () => {
    expect(bankVerdict(summary({ account_status: 'invalid' }), 'Asha Rao')).toEqual({
      status: 'REJECTED',
      state: 'FAILED',
      reason: 'The bank says this account does not exist or is not active.',
    });
  });

  it("rejects a failed check, with Razorpay's reason when it gave one", () => {
    expect(bankVerdict(summary({ status: 'failed', failure_reason: 'Beneficiary bank offline' }), 'Asha Rao')?.reason).toBe(
      'Beneficiary bank offline'
    );
    expect(bankVerdict(summary({ status: 'failed' }), 'Asha Rao')?.reason).toBe('The bank could not confirm this account.');
  });

  it('has no verdict while Razorpay is still checking', () => {
    expect(bankVerdict(summary({ status: 'created', account_status: '' }), 'Asha Rao')).toBeNull();
  });
});

describe('validationSummaryOf', () => {
  it('reads the results block and tolerates nulls', () => {
    expect(
      validationSummaryOf({ id: 'fav_1', status: 'completed', results: { account_status: 'active', registered_name: 'ASHA RAO' } })
    ).toEqual(summary({}));
    expect(validationSummaryOf({ id: 'fav_2', status: 'created', results: { account_status: null, registered_name: null } })).toEqual({
      id: 'fav_2',
      status: 'created',
      account_status: '',
      registered_name: '',
      failure_reason: '',
    });
    expect(validationSummaryOf({ id: 'fav_3', status: 'failed', status_details: { description: 'Bank offline' } }).failure_reason).toBe(
      'Bank offline'
    );
  });
});

describe('validationEventOf', () => {
  const entity = { id: 'fav_9', status: 'completed', results: { account_status: 'active', registered_name: 'ASHA RAO' } };

  it('reads both validation events', () => {
    for (const event of ['fund_account.validation.completed', 'fund_account.validation.failed']) {
      expect(validationEventOf({ event, payload: { 'fund_account.validation': { entity } } })?.id).toBe('fav_9');
    }
  });

  it('ignores payout events, other events and a payload with no id', () => {
    expect(validationEventOf({ event: 'payout.processed', payload: { 'fund_account.validation': { entity } } })).toBeNull();
    expect(validationEventOf({ event: 'payment.captured' })).toBeNull();
    expect(validationEventOf({ event: 'fund_account.validation.completed', payload: {} })).toBeNull();
  });
});
