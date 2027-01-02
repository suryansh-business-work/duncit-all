/**
 * The codes a member can use right now, for the Coupons screen: the running ones
 * that apply to any paid pod, plus the ones sent to them. A code whose uses are
 * gone, for everybody or for this member, is left out, so nothing listed here is
 * refused at checkout for its limits.
 */
import { Types } from 'mongoose';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { CONSUMED_REDEMPTION } from './coupon.holds';
import { CouponModel, type ICoupon } from './coupon.model';

/** How often this member has used each of these codes. */
async function usesBy(userId: string, codes: string[]): Promise<Map<string, number>> {
  const rows = await PaymentModel.aggregate<{ _id: string; uses: number }>([
    { $match: { user_id: new Types.ObjectId(userId), coupon_code: { $in: codes }, ...CONSUMED_REDEMPTION } },
    { $group: { _id: '$coupon_code', uses: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [row._id, row.uses]));
}

const usedUp = (coupon: ICoupon, uses: number) =>
  (coupon.max_uses != null && coupon.used_count >= coupon.max_uses) ||
  (coupon.per_user_limit != null && uses >= coupon.per_user_limit);

function toMyCoupon(coupon: ICoupon, now: number) {
  const until = coupon.valid_until;
  return {
    id: String(coupon._id),
    code: coupon.code,
    description: coupon.description ?? '',
    discount_pct: coupon.discount_pct,
    min_order_amount: coupon.min_order_amount,
    valid_until: until ? until.toISOString() : null,
    // Counted here, so a phone with a wrong clock still counts down right.
    expires_in_seconds: until ? Math.max(0, Math.round((until.getTime() - now) / 1000)) : null,
    offer_title: coupon.timed_offer?.title ?? null,
    offer_message: coupon.timed_offer?.message ?? null,
  };
}

export async function listMyCoupons(userId: string) {
  const now = new Date();
  const coupons = await CouponModel.find({
    is_active: true,
    scope: 'GLOBAL',
    $and: [
      { $or: [{ valid_from: null }, { valid_from: { $lte: now } }] },
      { $or: [{ valid_until: null }, { valid_until: { $gt: now } }] },
      { $or: [{ member_only: { $ne: true } }, { member_ids: new Types.ObjectId(userId) }] },
    ],
  }).sort({ discount_pct: -1, created_at: -1 });
  const uses = await usesBy(userId, coupons.map((coupon) => coupon.code));
  return coupons.filter((coupon) => !usedUp(coupon, uses.get(coupon.code) ?? 0)).map((coupon) => toMyCoupon(coupon, now.getTime()));
}
