jest.mock('@modules/finance/payment/razorpay.gateway', () => ({
  createRazorpayRefund: jest.fn().mockRejectedValue(new Error('not reached here')),
  listRazorpayRefunds: jest.fn().mockResolvedValue([]),
}));
jest.mock('@services/email/email.service', () => ({
  sendEmail: jest.fn().mockResolvedValue(undefined),
  sendPodRefundEmail: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@services/notify/notify.service', () => {
  const mocked = {
    notifyEach: jest.fn().mockResolvedValue([]), notifyEvent: jest.fn().mockResolvedValue(undefined),
  };
  // The fire-and-forget door sends the same event, so one mock records both.
  return { ...mocked, notifyLater: mocked.notifyEvent };
});
jest.mock('@modules/finance/payment/payment.gatewayRefund', () => ({
  ...jest.requireActual('@modules/finance/payment/payment.gatewayRefund'),
  sendSoon: jest.fn(),
}));
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn(() => () => undefined) }));

import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { sendPodRefundEmail } from '@services/email/email.service';
import { notifyEach } from '@services/notify/notify.service';
import { startClusterJob } from '@utils/clusterJob';
import { UserModel } from '@modules/access/user/user.model';
import { CoinBalanceModel, CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { coinService } from '@modules/finance/coin/coin.service';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PaymentGatewayRefundModel } from '@modules/finance/payment/payment.gatewayRefund.model';
import { settingsService } from '@modules/platform/settings/settings.service';
import { BackoutRequestModel } from '@modules/pods/podMember/backoutRequest.model';
import { RentalBookingModel } from '@modules/venues/venueRental/rentalBooking.model';
import { resumeCancellationRefunds, startCancellationRefundScheduler } from '../../pod.cancelMoney';
import { refundAndNotifyCancellation } from '../../pod.cancelRefund';
import { PodModel } from '../../pod.model';
import { runRefundHoldReleaseSweep } from '../../pod.refundHold';
import { cancellationRefundKey } from '../../pod.refundMoney';

/**
 * A cancelled pod pays back every guest, on a database that really has
 * transactions: whatever fails half way, the money is either all recorded or
 * still owed, and the sweep finishes it.
 */
useReplicaSet();

const MINUTE = 60_000;
const mailed = sendPodRefundEmail as jest.Mock;
let seq = 0;

const makePod = (over: Record<string, unknown> = {}) =>
  PodModel.create({
    pod_id: `cancel-tx-${++seq}`,
    pod_title: 'Hike',
    pod_hosts_id: [new Types.ObjectId()],
    club_id: new Types.ObjectId(),
    pod_description: 'd',
    pod_type: 'PAID',
    pod_date_time: new Date(Date.now() + 3 * 86_400_000),
    no_of_spots: 10,
    ...over,
  });
async function pay(podId: Types.ObjectId, over: Record<string, unknown> = {}) {
  const n = ++seq;
  const user = await UserModel.create({ auth: { email: `g${n}@x.com` }, profile: { first_name: 'Asha', last_name: 'Rao' } });
  await PodModel.updateOne({ _id: podId }, { $push: { pod_attendees: user._id } });
  return PaymentModel.create({
    payment_id: `PAY-CT-${n}`,
    user_id: user._id,
    user_name: 'Asha',
    user_email: `g${n}@x.com`,
    target_type: 'POD',
    pod_id: podId,
    description: 'Pod booking',
    subtotal: 500,
    total: 500,
    currency_symbol: '₹',
    status: 'SUCCESS',
    gateway: 'RAZORPAY',
    metadata: { razorpay_payment_id: `rzp_ct_${n}` },
    ...over,
  });
}
const cancel = async (podId: Types.ObjectId) =>
  refundAndNotifyCancellation(await PodModel.findById(podId).orFail(), 'admin1', 'Venue flooded', 'ADMIN');
const podOf = (id: Types.ObjectId) => PodModel.findById(id).setOptions({ includeDeleted: true }).lean().orFail();
const paymentOf = (id: unknown) => PaymentModel.findById(id).lean().orFail();
const refundsOf = (id: unknown) => PaymentGatewayRefundModel.find({ payment_doc_id: id }).lean();
const later = () => Date.now() + 11 * MINUTE;

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

describe('a pod cancellation', () => {
  it('refunds everyone else when one payment fails, and the sweep pays that one too', async () => {
    const pod = await makePod();
    const [first, second] = [await pay(pod._id), await pay(pod._id)];
    jest.spyOn(PaymentGatewayRefundModel, 'findOneAndUpdate').mockRejectedValueOnce(new Error('db down') as never);

    expect(await cancel(pod._id)).toBe(2);

    // Not half done: its money is not queued, so it does not read refunded either.
    expect((await paymentOf(first._id)).status).toBe('SUCCESS');
    expect((await paymentOf(second._id)).status).toBe('REFUNDED');
    expect((await podOf(pod._id)).cancel_refunds_due).toMatchObject({ reason: 'Venue flooded', initiated_by: 'ADMIN', actor_user_id: 'admin1' });
    expect(mailed.mock.calls.map(([mail]) => mail.to)).toEqual([second.user_email]);
    // Both guests are told what they get back.
    const quoted = (notifyEach as jest.Mock).mock.calls[0][0].map((message: { vars: { refund_amount: string } }) => message.vars.refund_amount);
    expect(quoted).toEqual(['₹500', '₹500']);

    expect(await resumeCancellationRefunds()).toBe(0);
    expect(await resumeCancellationRefunds(later())).toBe(1);

    expect((await paymentOf(first._id)).metadata).toMatchObject({ refunded_amount: 500, cancel_refund_amount: 500, refund_initiated_by: 'ADMIN' });
    expect(await refundsOf(first._id)).toEqual([expect.objectContaining({ amount_paise: 50000, status: 'QUEUED', source: 'POD_CANCELLATION' })]);
    expect(await refundsOf(second._id)).toHaveLength(1);
    expect((await podOf(pod._id)).cancel_refunds_due).toBeNull();
    expect(await resumeCancellationRefunds(later())).toBe(0);
  });

  it('is finished by the sweep when the server stopped right after the pod was cancelled', async () => {
    const pod = await makePod();
    const payment = await pay(pod._id, { coins_redeemed: 50, coins_earned: 7 });
    await BackoutRequestModel.create({
      backout_no: `BKO-CT-${seq}`,
      pod_id: pod._id,
      user_id: payment.user_id,
      member_id: new Types.ObjectId(),
      attempt_no: 1,
      status: 'IN_PROCESS',
    });
    await PodModel.updateOne(
      { _id: pod._id },
      { $set: { deleted_at: new Date(), cancel_refunds_due: { at: new Date(), reason: 'Rain', initiated_by: 'HOST', actor_user_id: 'h1' } } }
    );

    expect(await resumeCancellationRefunds(later())).toBe(1);

    expect((await paymentOf(payment._id)).status).toBe('REFUNDED');
    expect(await coinService.balanceOf(String(payment.user_id))).toBe(43);
    expect(await BackoutRequestModel.findOne({ pod_id: pod._id }).lean()).toMatchObject({
      status: 'CANCELLED',
      events: [expect.objectContaining({ status: 'CANCELLED', backout_count: 1 })],
    });
    expect(mailed).toHaveBeenCalledWith(expect.objectContaining({ amount: '₹500', reason: 'Rain' }));
  });

  it('returns the coins with the cash or neither', async () => {
    const pod = await makePod();
    const payment = await pay(pod._id, { coins_redeemed: 50 });
    jest.spyOn(CoinTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);

    await cancel(pod._id);
    expect((await paymentOf(payment._id)).status).toBe('SUCCESS');
    expect(await refundsOf(payment._id)).toEqual([]);

    await resumeCancellationRefunds(later());
    expect(await coinService.balanceOf(String(payment.user_id))).toBe(50);
    expect(await refundsOf(payment._id)).toHaveLength(1);
  });

  it('gives back only the coins and the money an earlier backout or product refund has not', async () => {
    const pod = await makePod();
    // ₹200 of tickets and ₹300 of products; the products and 20 of the coins already went back.
    const payment = await pay(pod._id, {
      coins_redeemed: 50,
      coins_earned: 10,
      metadata: { razorpay_payment_id: `rzp_back_${seq}`, product_cost_total: 300, refunded_amount: 300 },
    });
    const userId = String(payment.user_id);
    await CoinBalanceModel.create({ user_id: payment.user_id, balance: 100, lifetime_earned: 100 });
    await coinService.refundForBackout({ userId, backoutId: 'b1', paymentId: payment.payment_id, coins: 20, reason: 'Backout' });
    await coinService.revokeEarnForBackout({ userId, backoutId: 'b1', paymentId: payment.payment_id, coins: 4, reason: 'Backout' });

    await cancel(pod._id);

    expect((await paymentOf(payment._id)).metadata).toMatchObject({ refunded_amount: 500, cancel_refund_amount: 200 });
    // 100 + 20 − 4, then the other 30 back and the other 6 of the reward taken.
    expect(await coinService.balanceOf(userId)).toBe(140);
  });

  it('carries the rented items that are still out, and ends them with it', async () => {
    const pod = await makePod();
    const payment = await pay(pod._id, { metadata: { razorpay_payment_id: `rzp_rent_${seq}`, rental_total: 150 } });
    const item = { payment_doc_id: payment._id, payment_ref: payment.payment_id, pod_id: pod._id, venue_id: new Types.ObjectId(), user_id: payment.user_id, item_id: new Types.ObjectId(), name: 'Tent', unit: 'SLOT', rate: 50, units: 1, quantity: 1, deposit_amount: 0 };
    const [out] = await RentalBookingModel.create([
      { ...item, rent_amount: 100, status: 'BOOKED' },
      { ...item, item_id: new Types.ObjectId(), rent_amount: 50, status: 'RETURNED' },
    ]);

    await cancel(pod._id);

    expect((await paymentOf(payment._id)).metadata.cancel_refund_amount).toBe(450);
    expect(await RentalBookingModel.findById(out._id).lean()).toMatchObject({ status: 'CANCELLED', refund_due: 100, refund_status: 'IN_PAYMENT' });
  });

  it('stops where a revoke put the pod back on, and leaves an unreadable pod for the next sweep', async () => {
    const [open, broken] = [await makePod(), await makePod()];
    const [kept, waiting] = [await pay(open._id), await pay(broken._id)];
    const due = { at: new Date(), reason: 'Rain', initiated_by: 'HOST', actor_user_id: 'h1' };
    await PodModel.updateMany({ _id: { $in: [open._id, broken._id] } }, { $set: { deleted_at: new Date(), cancel_refunds_due: due } });
    const hold = jest.spyOn(settingsService, 'getPodCancelRefundHold');
    hold.mockImplementationOnce(async () => {
      await PodModel.updateOne({ _id: open._id, deleted_at: { $ne: null } }, { $set: { deleted_at: null, cancel_refunds_due: null } });
      return false;
    });
    hold.mockRejectedValueOnce(new Error('settings down'));

    expect(await resumeCancellationRefunds(later())).toBe(0);
    expect((await paymentOf(kept._id)).status).toBe('SUCCESS');
    expect((await paymentOf(waiting._id)).status).toBe('SUCCESS');

    expect(await resumeCancellationRefunds(later())).toBe(1);
    expect((await paymentOf(kept._id)).status).toBe('SUCCESS');
    expect((await paymentOf(waiting._id)).status).toBe('REFUNDED');
  });

  it('stays on the sweep list when the open backouts could not be closed', async () => {
    const pod = await makePod();
    const payment = await pay(pod._id);
    jest.spyOn(BackoutRequestModel, 'find').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    await cancel(pod._id);
    expect((await paymentOf(payment._id)).status).toBe('REFUNDED');
    expect((await podOf(pod._id)).cancel_refunds_due).toBeTruthy();

    expect(await resumeCancellationRefunds(later())).toBe(0);
    expect((await podOf(pod._id)).cancel_refunds_due).toBeNull();
  });

  it('pays an old payment that keeps no details, and leaves one that was refunded a moment before', async () => {
    const pod = await makePod();
    const [bare, gone] = [await pay(pod._id), await pay(pod._id)];
    await PaymentModel.collection.updateOne({ _id: bare._id }, { $set: { metadata: null } });
    const find = PaymentModel.find.bind(PaymentModel);
    // Both are on the list; then another refund ends the second one.
    const listed = jest.spyOn(PaymentModel, 'find').mockImplementationOnce(((...args: Parameters<typeof find>) => {
      listed.mockRestore();
      return find(...args).then(async (rows) => {
        await PaymentModel.updateOne({ _id: gone._id }, { $set: { status: 'REFUNDED' } });
        return rows;
      });
    }) as never);

    await cancel(pod._id);

    expect(await paymentOf(bare._id)).toMatchObject({ status: 'REFUNDED', metadata: { refunded_amount: 500 } });
    expect((await paymentOf(gone._id)).metadata.refunded_amount).toBeUndefined();
    expect(await refundsOf(gone._id)).toEqual([]);
  });

  it('runs its sweep as one cluster-wide job', async () => {
    startCancellationRefundScheduler();
    const job = (startClusterJob as jest.Mock).mock.calls[0][0];
    expect(job.component).toBe('pod-cancel-refunds');
    expect(await job.run()).toBe(0);
  });
});

describe('a held cancellation refund', () => {
  async function held(over: Record<string, unknown> = {}) {
    const pod = await makePod();
    const payment = await pay(pod._id, { coins_redeemed: 10, ...over });
    jest.spyOn(settingsService, 'getPodCancelRefundHold').mockResolvedValue(true);
    await cancel(pod._id);
    expect(await paymentOf(payment._id)).toMatchObject({ status: 'SUCCESS', metadata: { refund_hold: true, refund_hold_amount: 500 } });
    expect(mailed).not.toHaveBeenCalled();
    await PaymentModel.updateOne({ _id: payment._id }, { $set: { 'metadata.refund_hold_release_at': new Date(Date.now() - MINUTE) } });
    return payment;
  }

  it('closes one that was held without an amount, and says nothing it does not know', async () => {
    const payment = await held();
    const fields = ['refund_hold_amount', 'refund_hold_reason', 'refund_hold_initiated_by', 'refund_hold_initiator_id', 'refund_hold_pct'];
    await PaymentModel.updateOne({ _id: payment._id }, { $unset: Object.fromEntries(fields.map((field) => [`metadata.${field}`, 1])) });

    await runRefundHoldReleaseSweep();

    expect(await paymentOf(payment._id)).toMatchObject({
      status: 'REFUNDED',
      metadata: { refunded_amount: 0, refund_hold: false, refund_reason: '', refund_initiated_by: 'SYSTEM', refund_initiator_id: '' },
    });
    expect(await coinService.balanceOf(String(payment.user_id))).toBe(10);
  });

  it('stays due when its Razorpay refund cannot be queued', async () => {
    const payment = await held();
    jest.spyOn(PaymentGatewayRefundModel, 'findOneAndUpdate').mockRejectedValueOnce(new Error('db down') as never);

    expect(await runRefundHoldReleaseSweep()).toBe(0);
    expect(await paymentOf(payment._id)).toMatchObject({ status: 'SUCCESS', metadata: { refund_hold: true } });

    expect(await runRefundHoldReleaseSweep()).toBe(1);
    expect(await refundsOf(payment._id)).toEqual([
      expect.objectContaining({ idempotency_key: cancellationRefundKey(payment._id), amount_paise: 50000 }),
    ]);
    expect(await coinService.balanceOf(String(payment.user_id))).toBe(10);
    expect(await runRefundHoldReleaseSweep()).toBe(0);
  });

  it('never pays back more than is left after a backout refunded meanwhile', async () => {
    const payment = await held();
    await PaymentModel.updateOne({ _id: payment._id }, { $set: { 'metadata.refunded_amount': 120.5 } });

    expect(await runRefundHoldReleaseSweep()).toBe(1);

    expect((await paymentOf(payment._id)).metadata).toMatchObject({ refunded_amount: 500, cancel_refund_amount: 379.5, refund_hold: false });
    expect(mailed).toHaveBeenCalledWith(expect.objectContaining({ amount: '₹379.5' }));
  });

  it('is paid once when two sweeps meet', async () => {
    const payment = await held();
    const paid = await Promise.all([runRefundHoldReleaseSweep(), runRefundHoldReleaseSweep()]);
    expect(paid.reduce((sum, n) => sum + n, 0)).toBe(1);
    expect((await paymentOf(payment._id)).metadata.refunded_amount).toBe(500);
  });
});
