import type { Types } from 'mongoose';
import { createRazorpayRefund, listRazorpayRefunds, type RazorpayRefund } from '@modules/finance/payment/razorpay.gateway';
import { razorpayKeysFor } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { logs } from '@observability/log';
import { POS_LOG } from './venuePos.constants';
import { recordPosEvent, type VenueActor } from './venuePos.shared';
import { VenuePosOrderModel, type IPosRefund, type IVenuePosOrder } from './venuePosOrder.model';

/**
 * A UPI refund going back through the venue's own Razorpay account.
 *
 * Razorpay has no idempotency key on a refund, so every attempt first looks
 * for one already made with this refund's receipt, and only sends when there
 * is none. A refund is PROCESSED only when Razorpay says `processed`; while it
 * says `pending` (or did not answer) it stays PROCESSING and the sweep asks
 * again; `failed` frees the money to be refunded again.
 */

export const refundReceiptOf = (refundId: Types.ObjectId) => `pos_${refundId.toHexString()}`;

async function sendOrFind(order: IVenuePosOrder, refund: IPosRefund): Promise<RazorpayRefund | null> {
  const payment = order.payments.find((each) => refund.payment_id && each._id.equals(refund.payment_id));
  if (!payment?.razorpay_payment_id || !payment.razorpay_integration_id) {
    logs.server.warn(POS_LOG, 'refundWithoutPayment', { orderNo: order.order_no, refundId: refund._id.toHexString() });
    return null;
  }
  const keys = await razorpayKeysFor(payment.razorpay_integration_id);
  const receipt = refundReceiptOf(refund._id);
  const existing = (await listRazorpayRefunds(payment.razorpay_payment_id, keys)).find((each) => each.receipt === receipt);
  if (existing) return existing;
  return createRazorpayRefund({
    paymentId: payment.razorpay_payment_id,
    amountPaise: refund.amount_paise,
    receipt,
    notes: { kind: 'venue_pos', order_no: order.order_no, refund_id: refund._id.toHexString() },
    account: keys,
  });
}

const NEXT_STATUS: Record<string, 'PROCESSED' | 'FAILED' | null> = { processed: 'PROCESSED', failed: 'FAILED' };

/** Write Razorpay's answer onto a PROCESSING refund — once: a refund already decided is left as it is. */
async function applyAnswer(order: IVenuePosOrder, refund: IPosRefund, answer: RazorpayRefund, actor: VenueActor | null) {
  const next = NEXT_STATUS[answer.status] ?? null;
  const now = new Date();
  const updated = await VenuePosOrderModel.findOneAndUpdate(
    { _id: order._id, refunds: { $elemMatch: { _id: refund._id, status: 'PROCESSING' } } },
    {
      $set: {
        'refunds.$.razorpay_refund_id': answer.id,
        ...(next ? { 'refunds.$.status': next } : {}),
        ...(next === 'PROCESSED' ? { 'refunds.$.processed_at': now } : {}),
      },
      $inc: { version: 1 },
    },
    { new: true }
  );
  if (updated && next) {
    await recordPosEvent({
      venueId: order.venue_id,
      orderId: order._id,
      type: next === 'PROCESSED' ? 'REFUND_PROCESSED' : 'REFUND_FAILED',
      actor,
      data: { refund_id: refund._id, amount_paise: refund.amount_paise, method: refund.method },
      dedupeKey: `pos-refund:${next}:${refund._id.toHexString()}`,
    });
  }
  return updated ?? order;
}

/**
 * Push one PROCESSING UPI refund forward. Never throws: an approval already
 * stands, and a refund Razorpay did not answer is retried by the sweep — the
 * failure is logged, and the bill shows the refund still PROCESSING.
 */
export async function settleUpiRefund(order: IVenuePosOrder, refundId: Types.ObjectId, actor: VenueActor | null): Promise<IVenuePosOrder> {
  const refund = order.refunds.find((each) => each._id.equals(refundId));
  if (refund?.status !== 'PROCESSING' || refund.method !== 'ORIGINAL_UPI') return order;
  try {
    const answer = await sendOrFind(order, refund);
    return answer ? await applyAnswer(order, refund, answer, actor) : order;
  } catch (error) {
    logs.server.warn(POS_LOG, 'refundNotSent', { error, orderNo: order.order_no, refundId: refundId.toHexString() });
    return order;
  }
}
