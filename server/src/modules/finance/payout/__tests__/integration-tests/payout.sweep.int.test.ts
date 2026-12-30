/**
 * The scheduled check on payouts still in flight: a withdrawal or a transfer
 * whose message from Razorpay never came is settled without anybody pressing
 * Retry, and nothing is ever sent twice to find out.
 */
const gateway = {
  createContact: jest.fn(),
  createFundAccount: jest.fn(),
  createPayout: jest.fn(),
  fetchPayout: jest.fn(),
  findPayoutsByReference: jest.fn(),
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
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn(() => () => undefined) }));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { WalletWithdrawalModel } from '@modules/finance/wallet/wallet.model';
import { SYSTEM_ACTOR } from '../../payout.audit';
import { PayoutEventModel, SendMoneyTransferModel, type IPayoutState } from '../../payout.model';
import { refreshPayoutStatus, resumePayout } from '../../payout.refresh';
import { startPayoutSweep, sweepStalePayouts } from '../../payout.sweep';
import { retryTransfer } from '../../sendMoney.service';
import { retryWithdrawalPayout } from '../../withdrawal.retry';

const HOUR = 3_600_000;
const at = (id: string, status: string, over: Record<string, string> = {}) => ({ id, status, utr: '', failure_reason: '', reference_id: '', ...over });
const payoutOf = (id: string, over: Partial<IPayoutState> = {}) => ({
  status: 'PROCESSING',
  attempt: 1,
  idempotency_key: `${id}:1`,
  razorpay_payout_id: '',
  initiated_at: new Date(Date.now() - HOUR),
  ...over,
});
const account = { payout_method: 'IMPS', account_holder_name: 'Meera Nair', account_number: '123456789012', ifsc_code: 'HDFC0001234' };

const withdrawal = (id: string, payout: Partial<IPayoutState> = {}, over: Record<string, unknown> = {}) =>
  WalletWithdrawalModel.create({
    withdrawal_id: id,
    user_id: new Types.ObjectId(),
    beneficiary_name: 'Meera Nair',
    beneficiary_email: 'meera@example.com',
    amount: 2000,
    withdrawer_role: 'HOST',
    ...account,
    scheduled_for: new Date(),
    approval_status: 'APPROVED',
    payout: payoutOf(id, payout),
    ...over,
  });
const transfer = (id: string, payout: Partial<IPayoutState> = {}) =>
  SendMoneyTransferModel.create({
    transfer_id: id,
    request_id: `req_${id}`,
    recipient_user_id: new Types.ObjectId(),
    recipient_name: 'Ravi Nair',
    amount: 750,
    category: 'REIMBURSEMENT',
    reason: 'Cab fare',
    ...account,
    account_source: 'CUSTOM',
    initiated_by: new Types.ObjectId(),
    payout: payoutOf(id, payout),
  });
const withdrawalNow = (id: string) => WalletWithdrawalModel.findOne({ withdrawal_id: id }).lean().orFail();
const transferNow = (id: string) => SendMoneyTransferModel.findOne({ transfer_id: id }).lean().orFail();

beforeAll(async () => {
  await PayoutEventModel.init();
});
beforeEach(() => {
  Object.values(gateway).forEach((mock) => mock.mockReset());
  gateway.isPayoutConfigured.mockResolvedValue(true);
  gateway.createContact.mockResolvedValue('cont_1');
  gateway.createFundAccount.mockResolvedValue('fa_1');
  gateway.findPayoutsByReference.mockResolvedValue([]);
});
afterEach(() => jest.restoreAllMocks());

describe('a payout Razorpay already has', () => {
  it('is settled on Razorpay’s word when its message never came, and is not sent again', async () => {
    await withdrawal('wd_a', { razorpay_payout_id: 'pout_a' });
    await transfer('sm_a', { razorpay_payout_id: 'pout_b' });
    gateway.fetchPayout.mockImplementation(async (id: string) =>
      id === 'pout_a' ? at(id, 'processed', { utr: 'UTR1' }) : at(id, 'reversed', { failure_reason: 'Account closed' })
    );

    await expect(sweepStalePayouts()).resolves.toBe(2);

    expect(await withdrawalNow('wd_a')).toMatchObject({ status: 'PAID', payout: { status: 'PAID', utr: 'UTR1' } });
    expect((await transferNow('sm_a')).payout).toMatchObject({ status: 'FAILED', failure_reason: 'Account closed' });
    expect((await PayoutEventModel.find().sort({ subject_id: 1 }).lean()).map((e) => [e.subject_id, e.action, e.actor_name])).toEqual([
      ['sm_a', 'PAYOUT_FAILED', SYSTEM_ACTOR.name],
      ['wd_a', 'PAYOUT_PAID', SYSTEM_ACTOR.name],
    ]);
    expect(gateway.createPayout).not.toHaveBeenCalled();
  });

  it('is found by our reference when its answer was lost, and is not sent again', async () => {
    await withdrawal('wd_b', { attempt: 2, previous_payout_ids: ['pout_old'] });
    gateway.findPayoutsByReference.mockResolvedValue([at('pout_old', 'failed'), at('pout_new', 'processed')]);
    gateway.fetchPayout.mockResolvedValue(at('pout_new', 'processed', { utr: 'UTR2' }));

    await sweepStalePayouts();

    expect(gateway.findPayoutsByReference).toHaveBeenCalledWith('wd_b');
    expect(gateway.fetchPayout).toHaveBeenCalledWith('pout_new');
    expect((await withdrawalNow('wd_b')).payout).toMatchObject({ status: 'PAID', razorpay_payout_id: 'pout_new', attempt: 2 });
    expect(gateway.createPayout).not.toHaveBeenCalled();
  });
});

describe('a payout that never reached Razorpay', () => {
  it('is sent again under the key it was claimed with', async () => {
    await withdrawal('wd_c', { attempt: 2, idempotency_key: 'wd_c:2', previous_payout_ids: ['pout_old'] });
    await transfer('sm_c');
    // Only the earlier, failed attempt is there: that is not this one.
    gateway.findPayoutsByReference.mockImplementation(async (reference: string) => (reference === 'wd_c' ? [at('pout_old', 'failed')] : []));
    gateway.createPayout.mockImplementation(async (args: { reference: string }) => at(`pout_${args.reference}`, 'queued'));

    await sweepStalePayouts();

    expect(gateway.createPayout.mock.calls.map(([args]) => [args.reference, args.idempotencyKey, args.amountPaise])).toEqual([
      ['wd_c', 'wd_c:2', 200000],
      ['sm_c', 'sm_c:1', 75000],
    ]);
    expect((await withdrawalNow('wd_c')).payout).toMatchObject({ status: 'PROCESSING', razorpay_payout_id: 'pout_wd_c' });
    expect((await transferNow('sm_c')).payout).toMatchObject({ status: 'PROCESSING', razorpay_payout_id: 'pout_sm_c' });
  });
});

describe('Retry on a payout still in flight', () => {
  it('sends it again under the same key when Razorpay never got it', async () => {
    const { _id } = await withdrawal('wd_r');
    await transfer('sm_r');
    gateway.createPayout.mockImplementation(async (args: { reference: string }) => at(`pout_${args.reference}`, 'queued'));

    expect((await retryWithdrawalPayout(String(_id), SYSTEM_ACTOR)).payout).toMatchObject({ attempt: 1, razorpay_payout_id: 'pout_wd_r' });
    expect((await retryTransfer('sm_r', SYSTEM_ACTOR)).payout).toMatchObject({ attempt: 1, razorpay_payout_id: 'pout_sm_r' });

    expect(gateway.createPayout.mock.calls.map(([args]) => args.idempotencyKey)).toEqual(['wd_r:1', 'sm_r:1']);
  });

  it('has nothing to do for a withdrawal that was paid', async () => {
    const { _id } = await withdrawal('wd_s', { status: 'PAID', razorpay_payout_id: 'pout_s' });
    await expect(retryWithdrawalPayout(String(_id), SYSTEM_ACTOR)).rejects.toThrow('already paid');
    expect(gateway.createPayout).not.toHaveBeenCalled();
  });

  it('says so when there is no such payout to ask about', async () => {
    await expect(refreshPayoutStatus('SEND_MONEY', 'sm_gone', SYSTEM_ACTOR)).rejects.toThrow('no payout in progress');
    expect(gateway.fetchPayout).not.toHaveBeenCalled();
  });
});

describe('what the check leaves alone', () => {
  it('asks nothing about a payout sent minutes ago, a settled one, or a withdrawal that is over', async () => {
    await withdrawal('wd_new', { razorpay_payout_id: 'pout_1', initiated_at: new Date(Date.now() - 60_000) });
    await withdrawal('wd_done', { status: 'PAID', razorpay_payout_id: 'pout_2' }, { status: 'PAID' });
    await withdrawal('wd_rejected', { razorpay_payout_id: 'pout_3' }, { status: 'REJECTED' });
    await transfer('sm_failed', { status: 'FAILED' });

    await expect(sweepStalePayouts()).resolves.toBe(0);
    expect(gateway.isPayoutConfigured).not.toHaveBeenCalled();
    expect(gateway.fetchPayout).not.toHaveBeenCalled();
    expect(gateway.findPayoutsByReference).not.toHaveBeenCalled();
  });

  it('waits while payouts are not set up', async () => {
    await withdrawal('wd_d');
    gateway.isPayoutConfigured.mockResolvedValue(false);
    await expect(sweepStalePayouts()).resolves.toBe(0);
    expect(gateway.findPayoutsByReference).not.toHaveBeenCalled();
    expect((await withdrawalNow('wd_d')).payout?.status).toBe('PROCESSING');
  });

  it('does nothing for a payout that settled since it was listed', async () => {
    await transfer('sm_paid', { status: 'PAID', razorpay_payout_id: 'pout_1' });
    const resend = jest.fn();
    await expect(resumePayout('SEND_MONEY', 'sm_paid', SYSTEM_ACTOR, resend)).resolves.toBeUndefined();
    await expect(resumePayout('SEND_MONEY', 'sm_gone', SYSTEM_ACTOR, resend)).resolves.toBeUndefined();
    expect(resend).not.toHaveBeenCalled();
    expect(gateway.fetchPayout).not.toHaveBeenCalled();
  });
});

it('goes on to the next payout when Razorpay will not answer for one, and says which', async () => {
  const error = new Error('HTTP 503');
  const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  await withdrawal('wd_e', { razorpay_payout_id: 'pout_down' });
  await transfer('sm_e', { razorpay_payout_id: 'pout_up' });
  gateway.fetchPayout.mockImplementation(async (id: string) => {
    if (id === 'pout_down') throw error;
    return at(id, 'processed');
  });

  await sweepStalePayouts();

  expect(warn).toHaveBeenCalledWith('finance.payouts', 'sweep', { error, kind: 'WITHDRAWAL', record_id: 'wd_e' });
  expect((await withdrawalNow('wd_e')).payout?.status).toBe('PROCESSING');
  expect((await transferNow('sm_e')).payout.status).toBe('PAID');
});

it('runs every half hour on the scheduler leader', async () => {
  await transfer('sm_f', { razorpay_payout_id: 'pout_f' });
  gateway.fetchPayout.mockResolvedValue(at('pout_f', 'processed'));
  startPayoutSweep();
  const job = jest.mocked(startClusterJob).mock.calls.at(-1)![0];
  expect(job).toMatchObject({ component: 'finance.payouts', operation: 'sweep', intervalMs: 30 * 60_000 });
  await job.run();
  expect((await transferNow('sm_f')).payout.status).toBe('PAID');
});
