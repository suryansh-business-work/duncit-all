/**
 * settlePayout → Finance Slack alerts. What matters: only the caller that wins
 * the settle (the conditional update returns the row) speaks; a FAILED payout
 * is announced to Finance with the settled row, a PAID one is not (the payee is
 * notified instead), and a lost race (IGNORED) announces nothing.
 */
const announceWithdrawalFailed = jest.fn();
const announceTransferFailed = jest.fn();
const notifyMoneyOut = jest.fn();
const recordPayoutEvent = jest.fn();
const withdrawalUpdate = jest.fn();
const transferUpdate = jest.fn();

jest.mock('@modules/finance/finance/finance.slack', () => ({
  announceWithdrawalFailed: (r: unknown) => announceWithdrawalFailed(r),
  announceTransferFailed: (r: unknown) => announceTransferFailed(r),
}));
jest.mock('@modules/finance/wallet/wallet.model', () => ({
  WalletWithdrawalModel: { findOneAndUpdate: (...a: unknown[]) => withdrawalUpdate(...a) },
}));
jest.mock('../../payout.model', () => ({
  SendMoneyTransferModel: { findOneAndUpdate: (...a: unknown[]) => transferUpdate(...a) },
}));
jest.mock('../../payout.audit', () => ({ SYSTEM_ACTOR: { id: null, name: 'System' }, recordPayoutEvent: (a: unknown) => recordPayoutEvent(a) }));
jest.mock('../../payout.notify', () => ({ notifyMoneyOut: (a: unknown) => notifyMoneyOut(a) }));
jest.mock('@modules/hr/payroll/payroll.settle', () => ({ settlePayrollLine: jest.fn() }));

import { settlePayout } from '../../payout.settle';

const base = { razorpayPayoutId: 'pout_1', dedupeKey: 'evt_1', utr: '' };
const withdrawal = { withdrawal_id: 'wd_1', user_id: 'u1', beneficiary_name: 'Asha', beneficiary_email: 'a@x.com', amount: 500, payout: { failure_reason: 'IFSC', attempt: 1 } };
const transfer = { transfer_id: 'sm_1', recipient_user_id: 'u2', recipient_name: 'Vendor', recipient_email: 'v@x.com', amount: 90, reason: 'Rent' };

beforeEach(() => {
  jest.clearAllMocks();
  recordPayoutEvent.mockResolvedValue(undefined);
  notifyMoneyOut.mockResolvedValue(undefined);
});

describe('settlePayout withdrawal', () => {
  it('announces a FAILED withdrawal with the settled row', async () => {
    withdrawalUpdate.mockResolvedValue(withdrawal);
    await expect(settlePayout({ ...base, kind: 'WITHDRAWAL', recordId: 'wd_1', outcome: 'FAILED', failureReason: 'IFSC' } as never)).resolves.toBe('APPLIED');
    expect(announceWithdrawalFailed).toHaveBeenCalledWith(withdrawal);
    expect(notifyMoneyOut).not.toHaveBeenCalled();
  });

  it('notifies the payee, not Finance Slack, for a PAID withdrawal', async () => {
    withdrawalUpdate.mockResolvedValue(withdrawal);
    await settlePayout({ ...base, kind: 'WITHDRAWAL', recordId: 'wd_1', outcome: 'PAID' } as never);
    expect(notifyMoneyOut).toHaveBeenCalledWith(expect.objectContaining({ notice: 'WITHDRAWAL_PAID', recordId: 'wd_1' }));
    expect(announceWithdrawalFailed).not.toHaveBeenCalled();
  });

  it('announces nothing when another caller already settled it', async () => {
    withdrawalUpdate.mockResolvedValue(null);
    await expect(settlePayout({ ...base, kind: 'WITHDRAWAL', recordId: 'wd_1', outcome: 'FAILED' } as never)).resolves.toBe('IGNORED');
    expect(announceWithdrawalFailed).not.toHaveBeenCalled();
  });
});

describe('settlePayout send money', () => {
  it('announces a FAILED transfer with the settled row', async () => {
    transferUpdate.mockResolvedValue(transfer);
    await expect(settlePayout({ ...base, kind: 'SEND_MONEY', recordId: 'sm_1', outcome: 'FAILED', failureReason: 'Closed' } as never)).resolves.toBe('APPLIED');
    expect(announceTransferFailed).toHaveBeenCalledWith(transfer);
    expect(notifyMoneyOut).not.toHaveBeenCalled();
  });

  it('notifies the recipient, not Finance Slack, for a PAID transfer', async () => {
    transferUpdate.mockResolvedValue(transfer);
    await settlePayout({ ...base, kind: 'SEND_MONEY', recordId: 'sm_1', outcome: 'PAID' } as never);
    expect(notifyMoneyOut).toHaveBeenCalledWith(expect.objectContaining({ notice: 'SEND_MONEY_PAID', recordId: 'sm_1' }));
    expect(announceTransferFailed).not.toHaveBeenCalled();
  });

  it('announces nothing when the transfer settle loses the race', async () => {
    transferUpdate.mockResolvedValue(null);
    await expect(settlePayout({ ...base, kind: 'SEND_MONEY', recordId: 'sm_1', outcome: 'FAILED' } as never)).resolves.toBe('IGNORED');
    expect(announceTransferFailed).not.toHaveBeenCalled();
  });
});
