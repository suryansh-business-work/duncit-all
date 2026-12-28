const gateway = {
  createContact: jest.fn(),
  createFundAccount: jest.fn(),
  createPayout: jest.fn(),
  fetchPayout: jest.fn(),
  findPayoutsByReference: jest.fn().mockResolvedValue([]),
  isPayoutConfigured: jest.fn(),
};

jest.mock('../../razorpayX.gateway', () => ({
  ...jest.requireActual('../../razorpayX.gateway'),
  createContact: (...a: unknown[]) => gateway.createContact(...a),
  createFundAccount: (...a: unknown[]) => gateway.createFundAccount(...a),
  createPayout: (...a: unknown[]) => gateway.createPayout(...a),
  fetchPayout: (...a: unknown[]) => gateway.fetchPayout(...a),
  findPayoutsByReference: (...a: unknown[]) => gateway.findPayoutsByReference(...a),
  isPayoutConfigured: () => gateway.isPayoutConfigured(),
}));
jest.mock('../../payout.notify', () => ({ notifyMoneyOut: jest.fn() }));

import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { withTransaction } from '@utils/mongoTransaction';
import { WalletModel, WalletTransactionModel, WalletWithdrawalModel } from '@modules/finance/wallet/wallet.model';
import { recordPayoutEvent } from '../../payout.audit';
import { PayoutEventModel } from '../../payout.model';
import { settlePayout } from '../../payout.settle';
import { decideWithdrawal } from '../../withdrawal.decision';
import { retryWithdrawalPayout } from '../../withdrawal.retry';

/** Money leaving Duncit, on a database that really has transactions — as production does. */
useReplicaSet();

const actor = { id: String(new Types.ObjectId()), name: 'Finance One', role: 'FINANCE_MANAGER' };
const answer = (id: string, status: 'queued' | 'failed' = 'queued') => ({
  id,
  status,
  utr: '',
  failure_reason: status === 'failed' ? 'Beneficiary bank is down' : '',
  reference_id: 'x',
});

let seq = 0;
/** A withdrawal of 2000 out of 5000, approved, whose first payout Razorpay took and then failed. */
async function failedWithdrawal() {
  const userId = new Types.ObjectId();
  await WalletModel.create({ user_id: userId, balance: 3000 });
  const row = await WalletWithdrawalModel.create({
    withdrawal_id: `wd_tx${++seq}`,
    user_id: userId,
    beneficiary_name: 'Meera Nair',
    beneficiary_email: 'meera@example.com',
    amount: 2000,
    withdrawer_role: 'HOST',
    payout_method: 'IMPS',
    account_holder_name: 'Meera Nair',
    account_number: '123456789012',
    ifsc_code: 'HDFC0001234',
    scheduled_for: new Date(),
  });
  const id = String(row._id);
  gateway.createPayout.mockResolvedValueOnce(answer('pout_1', 'failed'));
  await decideWithdrawal({ id, decision: 'APPROVE', acknowledgeUnverifiedAccount: true, actor });
  return { id, withdrawalId: row.withdrawal_id, userId };
}

const reload = async (id: string) => WalletWithdrawalModel.findById(id).lean().orFail();
const balanceOf = async (userId: Types.ObjectId) => (await WalletModel.findOne({ user_id: userId }))?.balance;
const auditActions = async (id: string) =>
  (await PayoutEventModel.find({ subject_id: id }).sort({ created_at: 1, _id: 1 })).map((e) => e.action);
const lateFailureOf = (recordId: string, payoutId: string) =>
  settlePayout({
    kind: 'WITHDRAWAL',
    recordId,
    outcome: 'FAILED',
    razorpayPayoutId: payoutId,
    failureReason: 'Beneficiary bank is down',
    dedupeKey: `evt:late:${payoutId}`,
  });

beforeEach(() => {
  gateway.isPayoutConfigured.mockResolvedValue(true);
  gateway.createContact.mockResolvedValue('cont_1');
  gateway.createFundAccount.mockResolvedValue('fa_1');
});

describe('rejecting a withdrawal whose payout failed', () => {
  it('commits: the money is back in the wallet and both decisions are on the audit trail', async () => {
    const { id, withdrawalId, userId } = await failedWithdrawal();

    const rejected = await decideWithdrawal({ id, decision: 'REJECT', reason: 'Account cannot be paid', actor });

    expect(rejected.status).toBe('REJECTED');
    expect((await reload(id)).approval_status).toBe('REJECTED');
    expect(await balanceOf(userId)).toBe(5000);
    expect(await WalletTransactionModel.countDocuments({ user_id: userId, type: 'CREDIT', amount: 2000 })).toBe(1);
    expect(await auditActions(withdrawalId)).toEqual(['APPROVED', 'PAYOUT_FAILED', 'REJECTED']);
  });

  it('returns the money once when two people reject together', async () => {
    const { id, userId } = await failedWithdrawal();
    const reject = () => decideWithdrawal({ id, decision: 'REJECT', reason: 'Account cannot be paid', actor });

    const results = await Promise.allSettled([reject(), reject()]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await balanceOf(userId)).toBe(5000);
  });
});

describe('a rejection and a retry on the same failed payout', () => {
  it('never pays a withdrawal whose money went back to the wallet while Retry was starting', async () => {
    const { id, userId } = await failedWithdrawal();
    const sentBefore = gateway.createPayout.mock.calls.length;
    // Retry has read the row and is checking the payout set-up when the rejection lands.
    gateway.isPayoutConfigured.mockImplementationOnce(async () => {
      await decideWithdrawal({ id, decision: 'REJECT', reason: 'Account cannot be paid', actor });
      return true;
    });

    const after = await retryWithdrawalPayout(id, actor);

    expect(gateway.createPayout.mock.calls).toHaveLength(sentBefore);
    expect(after.status).toBe('REJECTED');
    expect(after.payout?.attempt).toBe(1);
    expect(await balanceOf(userId)).toBe(5000);
  });
});

it('retries for the system, which is nobody in particular', async () => {
  const { id } = await failedWithdrawal();
  gateway.createPayout.mockResolvedValueOnce(answer('pout_2'));
  await retryWithdrawalPayout(id, { ...actor, id: null });
  expect((await reload(id)).payout).toMatchObject({ status: 'PROCESSING', attempt: 2, initiated_by: null });
});

describe('late news about an earlier attempt', () => {
  it('does not fail the attempt that is on its way, so nobody is invited to pay twice', async () => {
    const { id, withdrawalId } = await failedWithdrawal();
    // Razorpay reports attempt 1 again after attempt 2 was sent, before its id is saved.
    gateway.createPayout.mockImplementationOnce(async () => {
      expect(await lateFailureOf(withdrawalId, 'pout_1')).toBe('IGNORED');
      return answer('pout_2');
    });

    await retryWithdrawalPayout(id, actor);

    expect((await reload(id)).payout).toMatchObject({ status: 'PROCESSING', attempt: 2, razorpay_payout_id: 'pout_2' });
  });

  it('still lets news about the current attempt settle it before its id is saved', async () => {
    const { id, withdrawalId } = await failedWithdrawal();
    gateway.createPayout.mockImplementationOnce(async () => {
      await settlePayout({
        kind: 'WITHDRAWAL',
        recordId: withdrawalId,
        outcome: 'PAID',
        razorpayPayoutId: 'pout_2',
        utr: 'UTR2',
        dedupeKey: 'evt:paid:2',
      });
      return answer('pout_2');
    });

    await retryWithdrawalPayout(id, actor);

    const row = await reload(id);
    expect(row.status).toBe('PAID');
    expect(row.payout).toMatchObject({ status: 'PAID', razorpay_payout_id: 'pout_2', utr: 'UTR2' });
  });

  it('remembers every earlier attempt, not only the last one', async () => {
    const { id, withdrawalId } = await failedWithdrawal();
    gateway.createPayout.mockResolvedValueOnce(answer('pout_2', 'failed'));
    await retryWithdrawalPayout(id, actor);
    gateway.createPayout.mockImplementationOnce(async () => {
      expect(await lateFailureOf(withdrawalId, 'pout_1')).toBe('IGNORED');
      expect(await lateFailureOf(withdrawalId, 'pout_2')).toBe('IGNORED');
      return answer('pout_3');
    });

    await retryWithdrawalPayout(id, actor);

    const payout = (await reload(id)).payout;
    expect(payout).toMatchObject({ status: 'PROCESSING', attempt: 3, razorpay_payout_id: 'pout_3' });
    expect(payout?.previous_payout_ids).toEqual(['pout_1', 'pout_2']);
  });
});

describe('the audit row of a decision', () => {
  const event = (session?: Parameters<typeof recordPayoutEvent>[1]) =>
    recordPayoutEvent(
      {
        kind: 'WITHDRAWAL',
        subjectId: 'wd_audit',
        action: 'APPROVED',
        userId: new Types.ObjectId(),
        userName: 'Meera Nair',
        requestedAmount: 10,
        actor,
        dedupeKey: 'wd:wd_audit:decision',
      },
      session
    );

  it('is written once outside a transaction, and a repeat is quietly ignored', async () => {
    await event();
    await expect(event()).resolves.toBeUndefined();
    expect(await PayoutEventModel.countDocuments({ subject_id: 'wd_audit' })).toBe(1);
  });

  it('fails loudly on a repeat inside a transaction, which the database has already undone', async () => {
    await event();
    await expect(withTransaction((session) => event(session))).rejects.toMatchObject({ code: 11000 });
  });
});
