import { Types } from 'mongoose';
import { z } from 'zod';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { approvalFor } from './venuePos.approval';
import { POS_ERROR, POS_LIMITS, POS_POWER, POS_REFUND_HOLDING, POS_REFUND_METHODS } from './venuePos.constants';
import { badField, fail, notFound, oid, opIdField, recordPosEvent } from './venuePos.shared';
import type { IPosRefund, IVenuePosOrder } from './venuePosOrder.model';
import { orderAndActor, registerOfOrder, type PosCaller } from './venuePosOrder.service';
import { changeOrder } from './venuePosOrder.write';
import { tillShift } from './venuePosPayment.service';
import { settleUpiRefund } from './venuePosRefund.settle';
import { VenueShiftModel } from './venueShift.model';

/**
 * Money going back. A cashier asks (PENDING: held back from what may still be
 * refunded, but not out of any drawer or account yet); a manager — their PIN
 * on a register, or the owner — approves. UPI goes back on the payment it
 * came in on, through the venue's own Razorpay, and is PROCESSED only when
 * Razorpay says so; cash comes out of the drawer of the shift open where it is
 * approved. Never more than was paid by that method.
 */

const requestSchema = z.object({
  order_id: idField('Choose a valid bill'),
  client_op_id: opIdField,
  amount_paise: z.number({ error: 'Enter the amount' }).int({ message: 'Enter the amount in whole paise' }).min(1, { message: 'Enter an amount' }),
  reason: z.string({ error: 'Say why' }).trim().min(2, { message: 'Say why' }).max(POS_LIMITS.reason),
  method: z.enum(POS_REFUND_METHODS, { error: 'Choose back to UPI or cash from the drawer' }),
  payment_id: idField('Choose a valid payment').nullish(),
  allocation: z.array(z.object({ line_id: idField('Choose a valid line'), qty: z.number().int().min(1) })).max(POS_LIMITS.linesPerOrder).nullish(),
});

const decideSchema = z.object({ order_id: idField('Choose a valid bill'), refund_id: idField('Choose a valid refund'), approval: z.unknown().optional() });
const rejectSchema = z.object({ order_id: idField('Choose a valid bill'), refund_id: idField('Choose a valid refund'), reason: z.string().trim().max(POS_LIMITS.reason).nullish() });

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const holding = (refund: IPosRefund) => POS_REFUND_HOLDING.includes(refund.status);

/** What may still go back on one UPI payment. */
export const upiRefundable = (order: IVenuePosOrder, paymentId: Types.ObjectId) => {
  const payment = order.payments.find((each) => each._id.equals(paymentId) && each.method === 'UPI' && each.status === 'CONFIRMED');
  if (!payment) return 0;
  return payment.amount_paise - sum(order.refunds.filter((r) => holding(r) && r.payment_id?.equals(paymentId)).map((r) => r.amount_paise));
};

/** What may still come out of a drawer: the cash paid, less cash refunds already asked for. */
export const cashRefundable = (order: IVenuePosOrder) =>
  sum(order.payments.filter((p) => p.method === 'CASH' && p.status === 'CONFIRMED').map((p) => p.amount_paise)) -
  sum(order.refunds.filter((r) => holding(r) && r.method === 'CASH_DRAWER').map((r) => r.amount_paise));

type RequestInput = z.output<typeof requestSchema>;

function upiPaymentFor(order: IVenuePosOrder, input: RequestInput): Types.ObjectId {
  if (input.payment_id) {
    const id = oid(input.payment_id);
    if (upiRefundable(order, id) < input.amount_paise) fail(POS_ERROR.refundExceeds, 'That is more than can go back on this UPI payment');
    return id;
  }
  const payment = order.payments.find((each) => upiRefundable(order, each._id) >= input.amount_paise);
  return payment?._id ?? fail(POS_ERROR.refundExceeds, 'No single UPI payment on this bill can take that refund: split it');
}

function checkAllocation(order: IVenuePosOrder, allocation: RequestInput['allocation']) {
  for (const [index, each] of (allocation ?? []).entries()) {
    const line = order.lines.find((l) => l._id.equals(oid(each.line_id)) && !l.voided);
    if (!line || each.qty > line.qty) badField(`allocation.${index}`, 'Choose items and quantities from this bill');
  }
}

const refundOf = (order: IVenuePosOrder, refundId: string) => order.refunds.find((each) => each._id.equals(oid(refundId))) ?? notFound('Refund');

export const venuePosRefundService = {
  async request(caller: PosCaller, raw: unknown) {
    const input = parseInput(requestSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.payments);
    const refundId = new Types.ObjectId();
    const change = await changeOrder(order._id, input.client_op_id, (current) => {
      if (current.status === 'VOID') fail(POS_ERROR.closed, 'Nothing was paid on a void bill');
      checkAllocation(current, input.allocation);
      const paymentId = input.method === 'ORIGINAL_UPI' ? upiPaymentFor(current, input) : null;
      if (input.method === 'CASH_DRAWER' && cashRefundable(current) < input.amount_paise) {
        fail(POS_ERROR.refundExceeds, 'That is more cash than was paid on this bill');
      }
      const refund = {
        _id: refundId,
        amount_paise: input.amount_paise,
        reason: input.reason,
        method: input.method,
        payment_id: paymentId,
        allocation: (input.allocation ?? []).map((each) => ({ line_id: oid(each.line_id), qty: each.qty })),
        status: 'PENDING',
        client_op_id: input.client_op_id,
        requested_by: actor.label,
        requested_at: new Date(),
      };
      return { $push: { refunds: refund } };
    });
    if (change.applied) {
      await recordPosEvent({ venueId: order.venue_id, orderId: order._id, type: 'REFUND_REQUESTED', actor, data: { refund_id: refundId, amount_paise: input.amount_paise, method: input.method, reason: input.reason } });
    }
    return change.order;
  },

  async approve(caller: PosCaller, raw: unknown) {
    const input = parseInput(decideSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.payments);
    const refund = refundOf(order, input.refund_id);
    // Approved already: a retry only nudges a UPI refund Razorpay has not answered yet.
    if (refund.status === 'PROCESSING') return settleUpiRefund(order, refund._id, actor);
    if (refund.status !== 'PENDING') return order;
    const approval = await approvalFor(actor, await registerOfOrder(order), input.approval);
    // Cash leaves the drawer of the till open here; a UPI refund is noted on the bill's register's open shift, if any.
    const shift = refund.method === 'CASH_DRAWER' ? await tillShift(actor, order) : null;
    const upiShift = shift ? null : await VenueShiftModel.findOne({ register_id: order.register_id, status: 'OPEN' }).select('_id').lean();
    const change = await changeOrder(order._id, `refund-approve:${input.refund_id}`, (current) => {
      const index = current.refunds.findIndex((each) => each._id.equals(refund._id));
      if (current.refunds[index]?.status !== 'PENDING') return {};
      const now = new Date();
      const decided = { status: shift ? 'PROCESSED' : 'PROCESSING', decided_by: approval.by, approved_by_staff_id: approval.staffId, decided_at: now };
      const where = shift ? { shift_id: shift._id, processed_at: now } : { shift_id: upiShift?._id ?? null };
      return { $set: Object.fromEntries(Object.entries({ ...decided, ...where }).map(([key, value]) => [`refunds.${index}.${key}`, value])) };
    });
    if (!change.applied || change.before?.refunds.find((each) => each._id.equals(refund._id))?.status !== 'PENDING') return change.order;
    await recordPosEvent({ venueId: order.venue_id, orderId: order._id, shiftId: shift?._id, type: shift ? 'REFUND_PROCESSED' : 'REFUND_APPROVED', actor, approvedByStaffId: approval.staffId, data: { refund_id: refund._id, amount_paise: refund.amount_paise, method: refund.method, approved_by: approval.by } });
    return shift ? change.order : settleUpiRefund(change.order, refund._id, actor);
  },

  async reject(caller: PosCaller, raw: unknown) {
    const input = parseInput(rejectSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.payments);
    const refund = refundOf(order, input.refund_id);
    const change = await changeOrder(order._id, `refund-reject:${input.refund_id}`, (current) => {
      const index = current.refunds.findIndex((each) => each._id.equals(refund._id));
      if (current.refunds[index]?.status !== 'PENDING') fail(POS_ERROR.conflict, 'This refund has already been decided');
      return {
        $set: {
          [`refunds.${index}.status`]: 'REJECTED',
          [`refunds.${index}.decided_by`]: actor.label,
          [`refunds.${index}.decided_at`]: new Date(),
          [`refunds.${index}.reject_reason`]: input.reason ?? '',
        },
      };
    });
    if (change.applied) {
      await recordPosEvent({ venueId: order.venue_id, orderId: order._id, type: 'REFUND_REJECTED', actor, data: { refund_id: refund._id, amount_paise: refund.amount_paise } });
    }
    return change.order;
  },
};
