import type { Types } from 'mongoose';
import { fetchRazorpayQr, fetchRazorpayQrPayments } from '@modules/finance/payment/razorpay.qrCode';
import { razorpayKeysFor } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { logs } from '@observability/log';
import { POS_LOG } from './venuePos.constants';
import { notFound, oid, recordPosEvent, type VenueActor } from './venuePos.shared';
import { confirmedPaise } from './venuePosOrder.lines';
import { VenuePosOrderModel, type IPosPayment, type IVenuePosOrder } from './venuePosOrder.model';
import { changeOrder, isLive } from './venuePosOrder.write';

/**
 * A payment becoming CONFIRMED, and the bill becoming PAID — exactly once.
 *
 * Both happen in ONE guarded write: the payment must still be PENDING and the
 * bill still the version it was read at, so of a till's check, a second till
 * and the sweep landing together exactly one write matches. The bill turns
 * PAID in that same write when the confirmed money reaches its total — never
 * because of a table, never twice. For UPI, Razorpay is the only authority:
 * nothing is confirmed unless it reports a CAPTURED payment of exactly the
 * QR's amount.
 */

/** The fields a bill takes when its last payment lands. */
export function paidFields(order: IVenuePosOrder, addPaise: number, shiftId: Types.ObjectId) {
  if (!isLive(order) || confirmedPaise(order) + addPaise !== order.total_paise) return {};
  return { status: 'PAID', paid_at: new Date(), paid_shift_id: shiftId };
}

async function auditSettled(before: IVenuePosOrder | null, after: IVenuePosOrder, payment: IPosPayment, actor: VenueActor | null) {
  await recordPosEvent({
    venueId: after.venue_id,
    orderId: after._id,
    shiftId: payment.shift_id,
    type: 'PAYMENT_CONFIRMED',
    actor,
    data: { method: payment.method, amount_paise: payment.amount_paise, order_no: after.order_no },
    dedupeKey: `pos-pay:${payment._id.toHexString()}`,
  });
  if (before?.status !== 'PAID' && after.status === 'PAID') {
    logs.server.info(POS_LOG, 'paid', { orderNo: after.order_no, venueId: after.venue_id.toHexString(), totalPaise: after.total_paise });
    await recordPosEvent({
      venueId: after.venue_id,
      orderId: after._id,
      shiftId: after.paid_shift_id,
      type: 'ORDER_PAID',
      actor,
      data: { order_no: after.order_no, total_paise: after.total_paise },
      dedupeKey: `pos-paid:${after._id.toHexString()}`,
    });
  }
}

/** The audit line of a payment just added: confirmed at once (cash, card) or waiting on its QR (UPI). */
export async function auditPaymentStart(before: IVenuePosOrder | null, after: IVenuePosOrder, payment: IPosPayment, actor: VenueActor | null) {
  if (payment.status === 'CONFIRMED') return auditSettled(before, after, payment, actor);
  await recordPosEvent({
    venueId: after.venue_id,
    orderId: after._id,
    shiftId: payment.shift_id,
    type: 'PAYMENT_STARTED',
    actor,
    data: { method: payment.method, amount_paise: payment.amount_paise, order_no: after.order_no },
    dedupeKey: `pos-paystart:${payment._id.toHexString()}`,
  });
}

/** Confirm a PENDING payment (and settle the bill). A payment already decided is left as it is. */
export async function confirmPayment(orderId: Types.ObjectId, paymentId: Types.ObjectId, razorpayPaymentId: string, actor: VenueActor | null) {
  let confirmed = null as IPosPayment | null;
  const change = await changeOrder(orderId, `confirm:${paymentId.toHexString()}`, (current) => {
    const index = current.payments.findIndex((payment) => payment._id.equals(paymentId));
    const payment = current.payments[index];
    confirmed = null;
    if (payment?.status !== 'PENDING') return {};
    confirmed = payment;
    return {
      $set: {
        [`payments.${index}.status`]: 'CONFIRMED',
        [`payments.${index}.confirmed_at`]: new Date(),
        [`payments.${index}.razorpay_payment_id`]: razorpayPaymentId,
        ...paidFields(current, payment.amount_paise, payment.shift_id),
      },
    };
  });
  if (change.applied && confirmed) await auditSettled(change.before, change.order, confirmed, actor);
  return change.order;
}

/** A PENDING payment that will never be paid: its QR closed (or could not be made) without a payment. */
export async function failPayment(order: IVenuePosOrder, paymentId: Types.ObjectId, reason: string, actor: VenueActor | null) {
  const failed = await VenuePosOrderModel.findOneAndUpdate(
    { _id: order._id, payments: { $elemMatch: { _id: paymentId, status: 'PENDING' } } },
    { $set: { 'payments.$.status': 'FAILED', 'payments.$.failed_reason': reason }, $inc: { version: 1 } },
    { new: true }
  );
  if (failed) {
    await recordPosEvent({ venueId: order.venue_id, orderId: order._id, type: 'PAYMENT_FAILED', actor, data: { payment_id: paymentId, reason }, dedupeKey: `pos-payfail:${paymentId.toHexString()}` });
  }
  return failed ?? order;
}

/**
 * Ask Razorpay about one PENDING UPI payment and act on its answer: confirm a
 * capture of exactly the amount, fail a QR that closed unpaid, and otherwise
 * leave it waiting. A capture of a different amount is left for a person.
 */
export async function reconcileUpiPayment(order: IVenuePosOrder, payment: IPosPayment, actor: VenueActor | null): Promise<IVenuePosOrder> {
  if (payment.status !== 'PENDING' || payment.method !== 'UPI') return order;
  await VenuePosOrderModel.updateOne({ _id: order._id, 'payments._id': payment._id }, { $set: { 'payments.$.checked_at': new Date() } });
  if (!payment.razorpay_qr_id || !payment.razorpay_integration_id) return order;
  const keys = await razorpayKeysFor(payment.razorpay_integration_id);
  const paid = await fetchRazorpayQrPayments(payment.razorpay_qr_id, keys);
  const captured = paid.find((each) => each.status === 'captured' && each.amount === payment.amount_paise);
  if (captured) return confirmPayment(order._id, payment._id, captured.id, actor);
  if (paid.some((each) => each.status === 'captured')) {
    logs.server.warn(POS_LOG, 'upiAmountMismatch', { orderNo: order.order_no, paymentId: payment._id.toHexString(), msg: 'captured amount differs from the QR — left for a human' });
    return order;
  }
  // Money held but not yet taken: wait for Razorpay to finish it.
  if (paid.some((each) => each.status === 'authorized')) return order;
  const qr = await fetchRazorpayQr(payment.razorpay_qr_id, keys);
  if (qr.status === 'closed') return failPayment(order, payment._id, 'The QR closed without a payment', actor);
  return order;
}

const paymentOf = (order: IVenuePosOrder, paymentId: string) => order.payments.find((payment) => payment._id.equals(oid(paymentId)));

/** One payment of a bill, or NOT_FOUND. A payment is never removed from its bill, so a bill read after it was added holds it. */
export const paymentIn = (order: IVenuePosOrder, paymentId: string): IPosPayment => paymentOf(order, paymentId) ?? notFound('Payment');
