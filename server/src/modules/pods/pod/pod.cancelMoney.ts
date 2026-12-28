/**
 * The money a cancelled pod owes its guests: every payment still standing is
 * refunded now, or held until the cancellation can no longer be revoked.
 *
 * The debt is written on the pod by the very write that cancels it
 * (`cancel_refunds_due`) and taken off only when every payment is settled. If
 * the server stops half way, or one payment cannot be refunded just then, the
 * sweep below picks the pod up again. Each payment is one transaction, so a
 * second pass finds it either untouched or done.
 */
import type { ClientSession, Types } from 'mongoose';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { withTransaction } from '@utils/mongoTransaction';
import { sendPodRefundEmail } from '@services/email/email.service';
import { PaymentModel, type IPayment } from '@modules/finance/payment/payment.model';
import { sendSoon } from '@modules/finance/payment/payment.gatewayRefund';
import { addRefunded } from '@modules/finance/payment/payment.refundRecord';
import type { IPaymentGatewayRefund } from '@modules/finance/payment/payment.gatewayRefund.model';
import { BackoutRequestModel } from '@modules/pods/podMember/backoutRequest.model';
import { addOnMoneyOf } from '@modules/venues/venueRental/rentalLines';
import { rentalLifecycleService } from '@modules/venues/venueRental/rentalLifecycle.service';
import { PodModel, type IPod, type IPodRefundsDue } from './pod.model';
import { holdRefundForPayment, refundHoldReleaseAt } from './pod.refundHold';
import { returnCancellationMoney } from './pod.refundMoney';

const MINUTE_MS = 60_000;
const SWEEP_INTERVAL_MS = 5 * MINUTE_MS;
const FIRST_SWEEP_DELAY_MS = 2 * MINUTE_MS;
/** Each settled payment renews the stamp, so an older one has nobody working on it. */
const RESUME_AFTER_MS = 10 * MINUTE_MS;
const BATCH_LIMIT = 20;

/** Every cancellation refund is the whole refundable amount. Stored on the refund
 * record, where cancellations made before this rule may hold less. */
const FULL_REFUND_PCT = 100;

/** Round to whole paise — refund figures are printed to people. */
export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** A payment the cancellation has not settled yet. A held refund is already promised. */
const OWED = { status: 'SUCCESS', 'metadata.refund_hold': { $ne: true } } as const;

/** What one guest gets back. `settled` is false when it could not be recorded yet and the sweep will do it. */
export interface CancellationRefund {
  payment: IPayment;
  refund: number;
  settled: boolean;
}

/**
 * Everything the guest paid that is not back yet: the ticket, the product
 * add-ons and the rented items that ride on the same payment. Of the rentals only
 * those still out return here: a line that sold out at capture, or a booking that
 * already ended, is refunded on its own rental record and must not be paid back
 * twice. Whatever the payment already gave back (a partial Backout, a cancelled
 * product order) comes off the whole.
 */
async function refundOf(payment: IPayment, session?: ClientSession): Promise<{ refund: number; rentals: number }> {
  const meta = payment.metadata ?? {};
  const ticket = Math.max(0, payment.total - addOnMoneyOf(meta));
  const products = Number(meta.product_cost_total) || 0;
  const rentals = await rentalLifecycleService.cancellableMoney(payment._id, session);
  const back = Number(meta.refunded_amount) || 0;
  return { refund: round2(Math.max(0, ticket + products + rentals - back)), rentals };
}

/**
 * Renew the pod's stamp inside the payment's transaction. No match means the
 * cancellation was revoked meanwhile: the pod is on again and owes nobody.
 */
async function stillCancelled(podId: Types.ObjectId, session?: ClientSession): Promise<boolean> {
  const pod = await PodModel.updateOne(
    { _id: podId, deleted_at: { $ne: null }, cancel_refunds_due: { $ne: null } },
    { $set: { 'cancel_refunds_due.at': new Date() } },
    { session }
  );
  return pod.matchedCount === 1;
}

const refundedNow = (refund: number, due: IPodRefundsDue) =>
  addRefunded(refund, {
    status: 'REFUNDED',
    // THIS cancellation's own share, kept apart from the running
    // refunded_amount because that total may already carry a Backout's
    // partial refund — and the revoke console quotes the cancellation's
    // figure as the loss, not the booking's whole refund history.
    'metadata.cancel_refund_amount': refund,
    'metadata.refund_reason': due.reason,
    'metadata.refunded_at': new Date().toISOString(),
    'metadata.refund_initiated_by': due.initiated_by,
    'metadata.refund_initiator_id': due.actor_user_id,
  });

/** Settle one payment, whole or not at all. Null when there is nothing (left) to do for it. */
async function settlePayment(podId: Types.ObjectId, paymentId: unknown, due: IPodRefundsDue, holdUntil: Date | null) {
  return withTransaction(async (session) => {
    if (!(await stillCancelled(podId, session))) return null;
    // Read here, not trusted from the list: another refund may just have landed on it.
    const payment = await PaymentModel.findOne({ _id: paymentId, ...OWED }, null, { session });
    if (!payment) return null;
    const { refund, rentals } = await refundOf(payment, session);
    let record: IPaymentGatewayRefund | null = null;
    if (holdUntil) {
      // The money moves when the release sweep pays it.
      await holdRefundForPayment({
        paymentId: payment._id,
        amount: refund,
        reason: due.reason,
        releaseAt: holdUntil,
        initiatedBy: due.initiated_by,
        initiatorId: due.actor_user_id,
        pct: FULL_REFUND_PCT,
        session,
      });
    } else {
      await PaymentModel.updateOne({ _id: payment._id }, [refundedNow(refund, due)], { session });
      record = await returnCancellationMoney({
        payment,
        refund,
        pct: FULL_REFUND_PCT,
        reason: due.reason,
        initiatedBy: due.initiated_by,
        initiatorId: due.actor_user_id,
        session,
      });
    }
    const ended = rentals > 0 ? await rentalLifecycleService.cancelForPayment(payment._id, session) : [];
    return { payment, refund, record, ended };
  });
}

/**
 * A cancelled pod can never fill a released seat, and the payments behind any
 * open Backout were just refunded — left IN_PROCESS, the Finance refund flow
 * would CONFLICT on them forever. Close them the way a rejoin does: CANCELLED,
 * with the transition on the immutable timeline.
 */
async function closeOpenBackouts(podId: Types.ObjectId): Promise<void> {
  const open = await BackoutRequestModel.find({ pod_id: podId, status: 'IN_PROCESS' }).select('attempt_no').lean();
  for (const request of open) {
    await BackoutRequestModel.updateOne(
      { _id: request._id, status: 'IN_PROCESS' },
      { $set: { status: 'CANCELLED' }, $push: { events: { status: 'CANCELLED', backout_count: request.attempt_no, at: new Date() } } }
    );
  }
}

/** Nothing is owed any more. A failure here only leaves the pod for the next sweep, which finds nothing left to pay. */
async function closeCancellation(podId: Types.ObjectId): Promise<void> {
  try {
    if (!(await stillCancelled(podId))) return;
    await closeOpenBackouts(podId);
    await PodModel.updateOne({ _id: podId, deleted_at: { $ne: null } }, { $set: { cancel_refunds_due: null } });
  } catch (error) {
    logs.server.error('pod', 'closeCancellation', { error, pod_id: String(podId), msg: 'closing open backouts failed' });
  }
}

/**
 * Refund every payment a cancelled pod still owes and send each payer their
 * refund note. Never throws for one payment: the others are still settled, and
 * the pod keeps its debt until the sweep has settled that one too.
 */
export async function settleCancelledPod(pod: IPod, due: IPodRefundsDue): Promise<CancellationRefund[]> {
  const podId = pod._id as Types.ObjectId;
  // Null pays now; a Date holds every refund until the pod's start, which is
  // also the last moment the cancellation could still be revoked.
  const holdUntil = await refundHoldReleaseAt(pod);
  const refunds: CancellationRefund[] = [];
  const records: Array<IPaymentGatewayRefund | null> = [];
  for (const payment of await PaymentModel.find({ pod_id: podId, ...OWED })) {
    try {
      const done = await settlePayment(podId, payment._id, due, holdUntil);
      if (!done) continue;
      refunds.push({ payment: done.payment, refund: done.refund, settled: true });
      records.push(done.record);
      await rentalLifecycleService.announceCancelled(done.ended);
    } catch (error) {
      logs.server.error('pod', 'settleCancelledPod', { error, pod_id: String(podId), payment_id: payment.payment_id, msg: 'refund not recorded yet — the sweep will try again' });
      // Still theirs, so the guest is quoted it all the same.
      refunds.push({ payment, refund: (await refundOf(payment)).refund, settled: false });
    }
  }
  // The refunds are recorded (the outbox); send them without making the person
  // who cancelled wait on Razorpay. Whatever does not go now, the sweep sends.
  sendSoon(records);
  if (refunds.every((entry) => entry.settled)) await closeCancellation(podId);
  // A HELD refund sends nothing here. "Your refund has been initiated" would be
  // untrue — no money has moved and, if the cancellation is revoked, none will.
  // The release sweep sends each note at the moment it becomes true.
  if (!holdUntil) await mailRefundNotes(pod, due, refunds);
  return refunds;
}

/** A payer with nothing left to refund gets no "refund initiated" note. Best-effort: the money has moved either way. */
async function mailRefundNotes(pod: IPod, due: IPodRefundsDue, refunds: CancellationRefund[]): Promise<void> {
  const sent = await Promise.allSettled(
    refunds
      .filter((entry) => entry.settled && entry.refund > 0)
      .map(async ({ payment, refund }) =>
        sendPodRefundEmail({
          to: payment.user_email,
          name: payment.user_name,
          pod_title: pod.pod_title,
          amount: `${payment.currency_symbol}${refund}`,
          reason: due.reason,
        })
      )
  );
  for (const result of sent) {
    if (result.status === 'rejected') logs.server.warn('pod', 'mailRefundNotes', { error: result.reason, pod_id: String(pod._id) });
  }
}

/** One sweep: finish every cancellation whose refunds stopped half way. Returns how many payments it settled. */
export async function resumeCancellationRefunds(now = Date.now()): Promise<number> {
  const pods = await PodModel.find({
    deleted_at: { $ne: null },
    'cancel_refunds_due.at': { $lt: new Date(now - RESUME_AFTER_MS) },
  }).limit(BATCH_LIMIT);
  let settled = 0;
  for (const pod of pods) {
    try {
      const refunds = await settleCancelledPod(pod, pod.cancel_refunds_due as IPodRefundsDue);
      settled += refunds.filter((entry) => entry.settled).length;
    } catch (error) {
      // One pod's failure never aborts the sweep — the next tick retries it.
      logs.server.error('pod', 'resumeCancellationRefunds', { error, pod_id: String(pod._id) });
    }
  }
  return settled;
}

/** Start the resume loop, on the scheduler leader. No-ops under NODE_ENV=test. */
export function startCancellationRefundScheduler(): () => void {
  return startClusterJob({
    component: 'pod-cancel-refunds',
    operation: 'sweep',
    firstDelayMs: FIRST_SWEEP_DELAY_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: () => resumeCancellationRefunds(),
  });
}
