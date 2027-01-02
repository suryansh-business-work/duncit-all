import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COUPON_COUNTDOWN_WINDOW_MS,
  missesCoupon,
  placeCoupons,
  showsCountdown,
  splitCoupons,
  watchCouponEnd,
  type MyCouponRow,
  type WalletCoupon,
} from '../src/my-coupons';

const NOW = 1_800_000_000_000;
const row = (code: string, over: Partial<MyCouponRow> = {}): MyCouponRow => ({
  id: code,
  code,
  description: '',
  discount_pct: 10,
  min_order_amount: 0,
  ...over,
});
const coupon = (code: string, endsIn: number | null, offer?: string): WalletCoupon => ({
  ...row(code, { offer_title: offer ?? null }),
  ends_at: endsIn === null ? null : NOW + endsIn,
});
const codes = (list: readonly WalletCoupon[]) => list.map((c) => c.code);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('placeCoupons', () => {
  it("puts the server's seconds left on this device's clock, and leaves an endless code endless", () => {
    const placed = placeCoupons([row('A', { expires_in_seconds: 90 }), row('B', { expires_in_seconds: null }), row('C')], NOW);
    expect(placed.map((c) => c.ends_at)).toEqual([NOW + 90_000, null, null]);
  });
});

describe('splitCoupons', () => {
  const list = [
    coupon('PLAIN', null),
    coupon('LATE', 5000, 'Later'),
    coupon('SOON', 1000, 'Sooner'),
    coupon('OPEN', null, 'No end'),
    coupon('SECOND', 9000),
    coupon('OVER', -1, 'Gone'),
  ];

  it('puts the running offers first to end on top, and drops what has ended', () => {
    const { running, others } = splitCoupons(list, NOW);
    expect(codes(running)).toEqual(['SOON', 'LATE', 'OPEN']);
    expect(codes(others)).toEqual(['PLAIN', 'SECOND']);
  });

  it('leads each section with the code a tapped notification named', () => {
    expect(codes(splitCoupons(list, NOW, 'LATE').running)).toEqual(['LATE', 'SOON', 'OPEN']);
    expect(codes(splitCoupons(list, NOW, 'SECOND').others)).toEqual(['SECOND', 'PLAIN']);
    expect(codes(splitCoupons(list, NOW, 'NOPE').running)).toEqual(['SOON', 'LATE', 'OPEN']);
  });
});

describe('missesCoupon', () => {
  it('is true only for a named code that was not read', () => {
    expect(missesCoupon([row('A')], 'B')).toBe(true);
    expect(missesCoupon([row('A')], 'A')).toBe(false);
    expect(missesCoupon([], null)).toBe(false);
    expect(missesCoupon([], undefined)).toBe(false);
  });
});

describe('showsCountdown', () => {
  it('counts down every offer, and another code only near its end', () => {
    expect(showsCountdown(coupon('A', COUPON_COUNTDOWN_WINDOW_MS * 2, 'Offer'), NOW)).toBe(true);
    expect(showsCountdown(coupon('B', COUPON_COUNTDOWN_WINDOW_MS), NOW)).toBe(true);
    expect(showsCountdown(coupon('C', COUPON_COUNTDOWN_WINDOW_MS + 1), NOW)).toBe(false);
    expect(showsCountdown(coupon('D', null, 'Offer'), NOW)).toBe(false);
  });
});

describe('watchCouponEnd', () => {
  it('calls once when the next live code ends', () => {
    const onEnd = vi.fn();
    watchCouponEnd([coupon('OVER', -5), coupon('B', 3000), coupon('A', 2000)], NOW, onEnd);
    vi.advanceTimersByTime(1999);
    expect(onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('can be stopped, and never waits longer than a timer can', () => {
    const onEnd = vi.fn();
    const stop = watchCouponEnd([coupon('A', 2000)], NOW, onEnd);
    stop();
    watchCouponEnd([coupon('FAR', 3_000_000_000)], NOW, onEnd);
    vi.advanceTimersByTime(1_999_999_999);
    expect(onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('sets no timer when nothing listed ends', () => {
    const onEnd = vi.fn();
    watchCouponEnd([], NOW, onEnd)();
    watchCouponEnd([coupon('PLAIN', null)], NOW, onEnd)();
    expect(vi.getTimerCount()).toBe(0);
  });
});
