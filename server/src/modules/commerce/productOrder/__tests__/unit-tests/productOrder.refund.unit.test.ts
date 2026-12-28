/**
 * Pod-shop refunds: the share worked out from what the buyer actually paid.
 * Claiming, sending and retrying one are proven against a real database in
 * productOrder.cancel.transactions and productOrder.refundRetry.
 */
import { refundShare } from '../../productOrder.refund';

const payment = (over: Record<string, unknown> = {}) =>
  ({ _id: 'pay1', total: 900, coupon_discount: 100, coins_redeemed: 100, metadata: {}, ...over }) as never;

describe('refundShare', () => {
  it('returns every rupee charged and every coin spent for the whole basket', () => {
    // 900 paid + 100 coupon + 100 coins = 1100 of goods
    expect(refundShare(payment(), 1100)).toEqual({ amount: 900, coins: 100 });
  });

  it('returns the same fraction of cash and coins for part of the goods, never the coupon', () => {
    expect(refundShare(payment(), 550)).toEqual({ amount: 450, coins: 50 });
  });

  it('never refunds more than was charged less what already went back', () => {
    const p = payment({ metadata: { refunded_amount: 800 } });
    expect(refundShare(p, 1100).amount).toBe(100);
    const spent = payment({ metadata: { refunded_amount: 5000 } });
    expect(refundShare(spent, 1100).amount).toBe(0);
  });

  it('caps the ratio at 1 and treats a negative or zero basis as nothing to refund', () => {
    expect(refundShare(payment(), 99999)).toEqual({ amount: 900, coins: 100 });
    expect(refundShare(payment(), -50)).toEqual({ amount: 0, coins: 0 });
    expect(refundShare(payment({ total: 0, coupon_discount: 0, coins_redeemed: 0 }), 500)).toEqual({
      amount: 0,
      coins: 0,
    });
  });

  it('ignores fractional or negative coins and reads missing fields as zero', () => {
    expect(refundShare(payment({ coins_redeemed: -5 }), 1000).coins).toBe(0);
    expect(refundShare(payment({ coins_redeemed: 10.9, total: 90, coupon_discount: 0 }), 100).coins).toBe(10);
    expect(refundShare({ metadata: undefined } as never, 10)).toEqual({ amount: 0, coins: 0 });
  });
});
