/**
 * A coupon's limits, kept under simultaneous checkouts.
 *
 * Reading `used_count` and incrementing it later let two checkouts both pass a
 * limit only one of them could use. So a checkout now RESERVES its use in one
 * conditional write on the coupon, and the payment finalizer turns that hold
 * into a counted use in another. A hold is dropped when its order cannot be
 * opened or its booking fails, and stops counting after `COUPON_HOLD_MS` when
 * the buyer simply walks away.
 *
 * `used_count` keeps its meaning: the payments that consumed the coupon, never
 * the checkouts still open. One buyer holds a coupon once: opening the checkout
 * again takes their earlier hold over instead of locking them out of their own
 * coupon.
 */
import { GraphQLError } from 'graphql';
import { Types, type ClientSession } from 'mongoose';
import { CouponModel } from './coupon.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';

/** Longer than a Razorpay sheet stays open, short enough to give the use back the same hour. */
export const COUPON_HOLD_MS = 30 * 60_000;

/** The checkout using a coupon: its payment reference and who is paying. */
export interface CouponUse {
  payment_id: string;
  userId?: string | null;
  email?: string | null;
}

/** Payments that consumed a coupon: the captured ones, plus pet-store COD
 * orders that are booked but whose cash is only collected on delivery. */
export const CONSUMED_REDEMPTION = {
  $or: [
    { status: 'SUCCESS' },
    { gateway: 'COD', finalize_state: { $in: ['CORE_DONE', 'COMPLETE'] } },
  ],
};

/** Who the per-person limit is counted against: the account, else a guest's email. */
export function redeemerFilter(userId: string | null | undefined, email: string | null | undefined) {
  if (userId) return { user_id: new Types.ObjectId(userId) };
  const address = String(email ?? '').trim().toLowerCase();
  return address ? { user_email: address } : null;
}

export const couponCodeOf = (code: unknown) => String(code).toUpperCase().trim();

const redeemerKey = (use: CouponUse) =>
  use.userId ? String(use.userId) : String(use.email ?? '').trim().toLowerCase() || use.payment_id;

const limitReached = () =>
  new GraphQLError('Coupon usage limit reached', { extensions: { code: 'COUPON_LIMIT_REACHED' } });

/** The live holds of everyone else: what a use of this coupon has to leave room for. */
const othersHolding = (use: CouponUse, now: Date) => ({
  $filter: {
    input: { $ifNull: ['$holds', []] },
    as: 'h',
    cond: {
      $and: [
        { $gt: ['$$h.expires_at', now] },
        { $ne: ['$$h.payment_id', use.payment_id] },
        { $ne: ['$$h.redeemer', redeemerKey(use)] },
      ],
    },
  },
});

const UNLIMITED = { $eq: [{ $ifNull: ['$max_uses', null] }, null] };
const roomBeside = (use: CouponUse, now: Date) => ({
  $lt: [{ $add: ['$used_count', { $size: othersHolding(use, now) }] }, '$max_uses'],
});

/** Take one use of a limited coupon for this checkout, or refuse it. No-op for an unlimited one. */
export async function reserveCoupon(code: string | null, use: CouponUse): Promise<void> {
  if (!code) return;
  const now = new Date();
  const hold = {
    payment_id: use.payment_id,
    redeemer: redeemerKey(use),
    expires_at: new Date(now.getTime() + COUPON_HOLD_MS),
  };
  const key = couponCodeOf(code);
  const held = await CouponModel.findOneAndUpdate(
    { code: key, max_uses: { $ne: null }, $expr: roomBeside(use, now) },
    [{ $set: { holds: { $concatArrays: [othersHolding(use, now), [{ $literal: hold }]] } } }]
  );
  if (!held && (await CouponModel.exists({ code: key, max_uses: { $ne: null } }))) throw limitReached();
}

/** Give a reserved use back. Safe to call twice, or for a checkout that held nothing. */
export async function releaseCoupon(code: string | null | undefined, paymentId: string): Promise<void> {
  if (!code) return;
  await CouponModel.updateOne({ code: couponCodeOf(code) }, { $pull: { holds: { payment_id: paymentId } } });
}

/**
 * Count one use for a paid checkout, never past either limit. Runs inside the
 * finalizer's transaction: `used_count` and the payment that consumed the
 * coupon land together, and a refusal rolls the booking back so the money goes
 * the way every failed booking's does. A coupon deleted since is no limit.
 */
export async function spendCoupon(code: string, use: CouponUse, session?: ClientSession): Promise<void> {
  const key = couponCodeOf(code);
  const holdsOne = { $in: [use.payment_id, { $ifNull: ['$holds.payment_id', []] }] };
  const allowed = {
    $or: [
      UNLIMITED,
      { $and: [{ $lt: ['$used_count', '$max_uses'] }, { $or: [holdsOne, roomBeside(use, new Date())] }] },
    ],
  };
  // The write comes first: two payments of one buyer then contend on this
  // document, so the second counts the first below instead of missing it.
  const coupon = await CouponModel.findOneAndUpdate(
    { code: key, $expr: allowed },
    { $inc: { used_count: 1 }, $pull: { holds: { payment_id: use.payment_id } } },
    { session }
  );
  if (!coupon) {
    if (await CouponModel.exists({ code: key }).session(session ?? null)) throw limitReached();
    return;
  }
  const redeemer = redeemerFilter(use.userId, use.email);
  if (coupon.per_user_limit == null || !redeemer) return;
  const used = await PaymentModel.countDocuments({
    ...redeemer,
    coupon_code: key,
    payment_id: { $ne: use.payment_id },
    ...CONSUMED_REDEMPTION,
  }).session(session ?? null);
  if (used < coupon.per_user_limit) return;
  // Undone by hand where the database runs no transaction; a rollback makes it moot.
  await CouponModel.updateOne({ code: key }, { $inc: { used_count: -1 } }, { session });
  throw new GraphQLError('You have already used this coupon', { extensions: { code: 'COUPON_LIMIT_REACHED' } });
}
