import { startClusterJob } from '@utils/clusterJob';
import { logs } from '@observability/log';
import { POS_LOG, POS_SWEEP_BATCH, POS_SWEEP_FIRST_DELAY_MS, POS_SWEEP_GRACE_MS, POS_SWEEP_INTERVAL_MS, POS_UPI_QR_MINUTES } from './venuePos.constants';
import { VenuePosOrderModel, type IPosPayment, type IVenuePosOrder } from './venuePosOrder.model';
import { failPayment, reconcileUpiPayment } from './venuePosPayment.settle';
import { settleUpiRefund } from './venuePosRefund.settle';

/**
 * The POS money sweep. It never takes money and never makes a QR: it only
 * finishes what a till started — confirming a UPI payment Razorpay captured
 * while nobody was looking, failing one whose QR closed unpaid, and asking
 * Razorpay again about a refund it has not answered. It runs whatever the
 * feature flags say, so switching a flag off never strands money mid-way.
 */

/** A QR that was never stored on its payment was never shown, so nobody can pay it. */
const NEVER_SHOWN_MS = POS_UPI_QR_MINUTES * 60_000;

async function eachSafely<T>(items: readonly T[], operation: string, run: (item: T) => Promise<unknown>) {
  for (const item of items) {
    try {
      await run(item);
    } catch (error) {
      logs.server.warn(POS_LOG, operation, { error, msg: 'sweep step failed' });
    }
  }
}

const waitingUpi = (payment: IPosPayment, now: number) =>
  payment.status === 'PENDING' &&
  payment.method === 'UPI' &&
  payment.created_at.getTime() <= now - POS_SWEEP_GRACE_MS &&
  (!payment.checked_at || payment.checked_at.getTime() <= now - POS_SWEEP_INTERVAL_MS);

async function settleWaiting(order: IVenuePosOrder, now: number) {
  for (const payment of order.payments.filter((each) => waitingUpi(each, now))) {
    if (!payment.razorpay_qr_id && payment.created_at.getTime() <= now - NEVER_SHOWN_MS) {
      await failPayment(order, payment._id, 'The QR was never shown', null);
    } else {
      await reconcileUpiPayment(order, payment, null);
    }
  }
}

async function nudgeRefunds(order: IVenuePosOrder) {
  for (const refund of order.refunds.filter((each) => each.status === 'PROCESSING')) {
    await settleUpiRefund(order, refund._id, null);
  }
}

export async function sweepVenuePos(now = Date.now()): Promise<void> {
  const waiting = await VenuePosOrderModel.find({
    payments: {
      $elemMatch: {
        status: 'PENDING',
        method: 'UPI',
        created_at: { $lte: new Date(now - POS_SWEEP_GRACE_MS) },
        $or: [{ checked_at: null }, { checked_at: { $lte: new Date(now - POS_SWEEP_INTERVAL_MS) } }],
      },
    },
  }).limit(POS_SWEEP_BATCH);
  await eachSafely(waiting, 'sweepPayments', (order) => settleWaiting(order, now));

  const owed = await VenuePosOrderModel.find({ 'refunds.status': 'PROCESSING' }).sort({ updated_at: 1 }).limit(POS_SWEEP_BATCH);
  await eachSafely(owed, 'sweepRefunds', nudgeRefunds);
}

/** Start the POS sweep. No-ops under NODE_ENV=test. */
export function startVenuePosSweep(): void {
  startClusterJob({
    component: POS_LOG,
    operation: 'sweep',
    firstDelayMs: POS_SWEEP_FIRST_DELAY_MS,
    intervalMs: POS_SWEEP_INTERVAL_MS,
    run: () => sweepVenuePos(),
  });
}
