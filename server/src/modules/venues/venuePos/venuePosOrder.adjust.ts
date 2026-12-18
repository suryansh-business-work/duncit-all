import type { Types } from 'mongoose';
import { z } from 'zod';
import { VenueFoodCouponModel } from '@modules/venues/venueFood/venueFoodCoupon.model';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { approvalFor } from './venuePos.approval';
import { POS_DISCOUNT_KINDS, POS_ERROR, POS_LIMITS, POS_POWER } from './venuePos.constants';
import { badField, fail, oid, opIdField, recordPosEvent } from './venuePos.shared';
import { committedPaise, plainLine, totalsOf } from './venuePosOrder.lines';
import { VenueKotModel } from './venueKot.model';
import { VenuePosOrderModel, type IPosDiscount, type IVenuePosOrder } from './venuePosOrder.model';
import { orderAndActor, registerOfOrder, type PosCaller } from './venuePosOrder.service';
import { assertLive, changeOrder, loadOrder } from './venuePosOrder.write';

/** The two changes that need more than a cashier: a discount, and two bills becoming one. */

const discountSchema = z.object({
  order_id: idField('Choose a valid bill'),
  client_op_id: opIdField,
  kind: z.enum(POS_DISCOUNT_KINDS, { error: 'Choose an amount, a percent or a coupon' }),
  /** Paise for AMOUNT; a percent for PERCENT. Ignored for COUPON. */
  value: z.number({ error: 'Enter the discount' }).min(0, { message: 'A discount cannot be negative' }).nullish(),
  coupon_code: z.string().trim().max(40).nullish(),
  reason: z.string({ error: 'Say why' }).trim().min(2, { message: 'Say why' }).max(POS_LIMITS.reason),
  approval: z.unknown().optional(),
});

const mergeSchema = z.object({
  target_order_id: idField('Choose the bill to keep'),
  source_order_id: idField('Choose the bill to merge in'),
  client_op_id: opIdField,
});

type DiscountInput = z.output<typeof discountSchema>;

/**
 * A venue food coupon at the counter. Only a coupon without a use limit: those
 * limits are counted on paid QR orders by phone number (venueFoodCoupon.redemption),
 * which a counter bill has none of, so they are refused here rather than bypassed.
 */
async function couponPercent(venueId: Types.ObjectId, code: string, subtotalPaise: number): Promise<{ percent: number; code: string }> {
  const now = new Date();
  const coupon = await VenueFoodCouponModel.findOne({ venue_id: venueId, code: code.toUpperCase(), is_active: true }).lean();
  const live = coupon && (!coupon.valid_from || coupon.valid_from <= now) && (!coupon.valid_until || coupon.valid_until >= now);
  if (!coupon || !live) return badField('coupon_code', 'That coupon is not valid right now');
  if (coupon.max_uses !== null || coupon.per_phone_limit !== null) return badField('coupon_code', 'This coupon has a use limit: it works on QR orders only');
  if (subtotalPaise < coupon.min_order_paise) return badField('coupon_code', 'The bill is below this coupon’s minimum');
  return { percent: coupon.discount_pct, code: coupon.code };
}

async function discountValue(order: IVenuePosOrder, input: DiscountInput): Promise<{ value: number; code: string }> {
  if (input.kind === 'COUPON') {
    if (!input.coupon_code) return badField('coupon_code', 'Enter the coupon code');
    const coupon = await couponPercent(order.venue_id, input.coupon_code, order.subtotal_paise);
    return { value: coupon.percent, code: coupon.code };
  }
  const value = input.value ?? badField('value', 'Enter the discount');
  if (input.kind === 'AMOUNT' && !Number.isSafeInteger(value)) badField('value', 'Enter the amount in whole paise');
  if (input.kind === 'PERCENT' && value > 100) badField('value', 'Enter a percent from 0 to 100');
  return { value, code: '' };
}

export const venuePosAdjustService = {
  async applyDiscount(caller: PosCaller, raw: unknown) {
    const input = parseInput(discountSchema, raw);
    const { order, actor } = await orderAndActor(caller, input.order_id, POS_POWER.billing);
    if (order.ops.includes(input.client_op_id)) return order;
    assertLive(order);
    const approval = await approvalFor(actor, await registerOfOrder(order), input.approval);
    const { value, code } = await discountValue(order, input);
    const discount: IPosDiscount = {
      kind: input.kind,
      value,
      coupon_code: code,
      amount_paise: 0,
      reason: input.reason,
      applied_by: actor.label,
      approved_by_staff_id: approval.staffId,
      approved_at: new Date(),
    };
    const change = await changeOrder(order._id, input.client_op_id, (current) => {
      assertLive(current);
      const totals = totalsOf(current, current.lines, discount);
      if (totals.total_paise < committedPaise(current)) fail(POS_ERROR.overpayment, 'The bill cannot drop below what has already been paid');
      return { $set: totals };
    });
    // One line per applied discount: a write that raced in as a replay finds its line already there.
    await recordPosEvent({
      venueId: order.venue_id,
      orderId: order._id,
      type: 'DISCOUNT_APPLIED',
      actor,
      approvedByStaffId: approval.staffId,
      data: { kind: input.kind, value, coupon_code: code, amount_paise: change.order.discount_paise, reason: input.reason, approved_by: approval.by },
      dedupeKey: `discount:${order._id.toHexString()}:${input.client_op_id}`,
    });
    return change.order;
  },

  /**
   * Two open bills of one venue become one: the source's lines (sent ones with
   * their tickets) join the target, and the source is voided as merged. Two
   * writes, in this order, each guarded: if the target refuses, the source is
   * put back exactly as it was (and forgets the op id, so a retry starts over).
   */
  async merge(caller: PosCaller, raw: unknown) {
    const input = parseInput(mergeSchema, raw);
    if (input.target_order_id === input.source_order_id) badField('source_order_id', 'Choose two different bills');
    const { order: target, actor } = await orderAndActor(caller, input.target_order_id, POS_POWER.billing);
    if (target.ops.includes(input.client_op_id)) return target;
    const source = await loadOrder(oid(input.source_order_id));
    if (!source.venue_id.equals(target.venue_id)) return badField('source_order_id', 'Both bills must be of this venue');
    assertLive(target);
    const sourceChange = await changeOrder(source._id, input.client_op_id, (current) => {
      assertLive(current);
      if (committedPaise(current) > 0 || current.refunds.length > 0) fail(POS_ERROR.closed, 'Money was taken on the bill being merged in: settle it on its own');
      return { $set: { status: 'VOID', voided_at: new Date(), void_reason: `Merged into ${target.order_no}`, voided_by: actor.label, merged_into: target._id } };
    });
    const before = sourceChange.before ?? sourceChange.order;
    let merged: IVenuePosOrder;
    try {
      merged = (await changeOrder(target._id, input.client_op_id, (current) => {
        assertLive(current);
        const lines = [...current.lines.map(plainLine), ...before.lines.map(plainLine)];
        if (lines.length > POS_LIMITS.linesPerOrder) fail(POS_ERROR.closed, `A bill can hold at most ${POS_LIMITS.linesPerOrder} lines`);
        // Both tables' notes stay: an allergy on either bill must still reach the kitchen.
        const note = [...new Set([current.note, before.note])].filter(Boolean).join(' · ').slice(0, POS_LIMITS.note);
        return { $set: { lines, note, ...totalsOf(current, lines, current.discount) } };
      })).order;
    } catch (error) {
      await VenuePosOrderModel.updateOne(
        { _id: source._id, status: 'VOID', merged_into: target._id },
        {
          $set: { status: before.status, voided_at: null, void_reason: '', voided_by: '', merged_into: null },
          $pull: { ops: input.client_op_id },
          $inc: { version: 1 },
        }
      );
      throw error;
    }
    await VenueKotModel.updateMany({ order_id: source._id }, { $set: { order_id: target._id, order_no: target.order_no } });
    await recordPosEvent({
      venueId: target.venue_id,
      orderId: target._id,
      type: 'ORDER_MERGED',
      actor,
      data: { source_order_no: source.order_no, target_order_no: target.order_no, total_paise: merged.total_paise },
      dedupeKey: `merge:${target._id.toHexString()}:${input.client_op_id}`,
    });
    return merged;
  },
};
