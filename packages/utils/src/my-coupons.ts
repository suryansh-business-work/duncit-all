/**
 * The member's Coupons screen, shared by mWeb and the native app: which codes
 * are running offers, which are counted down, and when the list changes because
 * one has ended.
 */

/** One row of `myCoupons`. */
export interface MyCouponRow {
  id: string;
  code: string;
  description: string;
  discount_pct: number;
  min_order_amount: number;
  valid_until?: string | null;
  /** Seconds left, as the server counted them. */
  expires_in_seconds?: number | null;
  offer_title?: string | null;
  offer_message?: string | null;
}

/** A coupon with its end on this device's clock; null for one that never ends. */
export type WalletCoupon = MyCouponRow & { ends_at: number | null };

/** A code ending further off than this shows its date instead of a countdown. */
export const COUPON_COUNTDOWN_WINDOW_MS = 72 * 60 * 60 * 1000;
/** The longest wait a timer takes. */
const MAX_TIMER_MS = 2_000_000_000;

export function placeCoupons(rows: readonly MyCouponRow[], readAt: number): WalletCoupon[] {
  return rows.map((row) => ({
    ...row,
    ends_at: typeof row.expires_in_seconds === 'number' ? readAt + row.expires_in_seconds * 1000 : null,
  }));
}

const isLive = (coupon: WalletCoupon, now: number) => coupon.ends_at === null || coupon.ends_at > now;
const endsAt = (coupon: WalletCoupon) => coupon.ends_at ?? Number.MAX_SAFE_INTEGER;

/**
 * The running offers, the one ending first on top, then every other code.
 * `focusCode` (the code a tapped notification named) leads its own section.
 */
export function splitCoupons(coupons: readonly WalletCoupon[], now: number, focusCode?: string | null) {
  const live = coupons.filter((coupon) => isLive(coupon, now));
  const named = (a: WalletCoupon, b: WalletCoupon) => Number(b.code === focusCode) - Number(a.code === focusCode);
  return {
    running: live.filter((coupon) => !!coupon.offer_title).sort((a, b) => named(a, b) || endsAt(a) - endsAt(b)),
    others: live.filter((coupon) => !coupon.offer_title).sort(named),
  };
}

/** The named code is not in what was read, so the screen reads again (an offer sent since). */
export const missesCoupon = (rows: readonly MyCouponRow[], code?: string | null): boolean =>
  !!code && !rows.some((row) => row.code === code);

/** An offer always counts down; another code only once its end is near. */
export const showsCountdown = (coupon: WalletCoupon, now: number): coupon is WalletCoupon & { ends_at: number } =>
  coupon.ends_at !== null && (!!coupon.offer_title || coupon.ends_at - now <= COUPON_COUNTDOWN_WINDOW_MS);

/** Calls `onEnd` when the next live code ends. Returns its stop. */
export function watchCouponEnd(coupons: readonly WalletCoupon[], now: number, onEnd: () => void): () => void {
  const next = Math.min(...coupons.filter((coupon) => isLive(coupon, now)).map(endsAt));
  if (!Number.isFinite(next) || next === Number.MAX_SAFE_INTEGER) return () => {};
  const timer = setTimeout(onEnd, Math.min(next - now, MAX_TIMER_MS));
  return () => clearTimeout(timer);
}
