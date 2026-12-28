import { Types } from 'mongoose';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { CouponModel } from '../../coupon.model';
import { COUPON_HOLD_MS, type CouponUse } from '../../coupon.holds';
import { couponService } from '../../coupon.service';

/** A coupon's limits under simultaneous checkouts, on a real collection. */
const LIMIT = { extensions: { code: 'COUPON_LIMIT_REACHED' } };
let seq = 0;

const use = (over: Partial<CouponUse> = {}): CouponUse => ({
  payment_id: `pay_${++seq}`,
  userId: new Types.ObjectId().toString(),
  ...over,
});
const coupon = (over: Record<string, unknown> = {}) =>
  CouponModel.create({ code: 'LAST', discount_pct: 10, scope: 'GLOBAL', max_uses: 1, ...over });
const holds = async () => (await CouponModel.findOne({ code: 'LAST' }).select('+holds').lean())?.holds ?? [];
const usedCount = async () => (await CouponModel.findOne({ code: 'LAST' }).lean())?.used_count;
const paid = (who: CouponUse, over: Record<string, unknown> = {}) =>
  PaymentModel.create({
    payment_id: who.payment_id,
    user_id: who.userId ?? null,
    user_name: 'A',
    user_email: who.email ?? 'a@x.com',
    subtotal: 100,
    total: 90,
    coupon_code: 'LAST',
    status: 'SUCCESS',
    ...over,
  });

describe('reserving a coupon at checkout', () => {
  it('lets only one of many simultaneous checkouts take the last use', async () => {
    await coupon();
    const results = await Promise.allSettled([use(), use(), use(), use()].map((u) => couponService.reserve('last', u)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(refused?.reason).toMatchObject(LIMIT);
    expect(await holds()).toHaveLength(1);
    // A hold is not a redemption.
    expect(await usedCount()).toBe(0);
  });

  it('counts the uses already made', async () => {
    await coupon({ max_uses: 2, used_count: 1 });
    await couponService.reserve('LAST', use());
    await expect(couponService.reserve('LAST', use())).rejects.toMatchObject(LIMIT);
  });

  it('lets the same buyer open the checkout again, taking their own hold over', async () => {
    await coupon();
    const first = use();
    const again = use({ userId: first.userId });
    await couponService.reserve('LAST', first);
    await couponService.reserve('LAST', again);
    await couponService.reserve('LAST', again);
    expect((await holds()).map((h) => h.payment_id)).toEqual([again.payment_id]);
  });

  it('knows a guest by email, and treats an anonymous checkout as its own buyer', async () => {
    await coupon({ max_uses: 2 });
    await couponService.reserve('LAST', use({ userId: null, email: ' Asha@X.com ' }));
    await couponService.reserve('LAST', use({ userId: null, email: 'asha@x.com' }));
    expect(await holds()).toHaveLength(1);
    await couponService.reserve('LAST', use({ userId: null }));
    await expect(couponService.reserve('LAST', use({ userId: null }))).rejects.toMatchObject(LIMIT);
  });

  it('gives the use back after an abandoned checkout, and when it is released', async () => {
    await coupon();
    const gone = use();
    await couponService.reserve('LAST', gone);
    await CouponModel.updateOne({ code: 'LAST' }, { $set: { 'holds.0.expires_at': new Date(Date.now() - 1) } });
    const second = use();
    await couponService.reserve('LAST', second);
    expect((await holds()).map((h) => h.payment_id)).toEqual([second.payment_id]);

    await couponService.release('last', second.payment_id);
    await couponService.release('LAST', second.payment_id);
    expect(await holds()).toEqual([]);
    await couponService.reserve('LAST', use());
    expect((await holds())[0].expires_at.getTime()).toBeGreaterThan(Date.now() + COUPON_HOLD_MS - 60_000);
  });

  it('writes nothing for an unlimited coupon, an unknown code or no coupon', async () => {
    await coupon({ max_uses: null });
    await couponService.reserve('LAST', use());
    expect(await holds()).toEqual([]);
    await expect(couponService.reserve('GHOST', use())).resolves.toBeUndefined();
    await expect(couponService.reserve(null, use())).resolves.toBeUndefined();
    await expect(couponService.release(null, 'pay_x')).resolves.toBeUndefined();
  });
});

describe('spending a coupon when the payment lands', () => {
  it('turns the hold into one counted use', async () => {
    await coupon();
    const buyer = use();
    await couponService.reserve('LAST', buyer);
    await couponService.recordRedemption('last', buyer);
    expect(await usedCount()).toBe(1);
    expect(await holds()).toEqual([]);
  });

  it("never passes the total limit, nor takes a use held by someone else's open checkout", async () => {
    await coupon();
    const holder = use();
    await couponService.reserve('LAST', holder);
    await expect(couponService.recordRedemption('LAST', use())).rejects.toMatchObject(LIMIT);
    await couponService.recordRedemption('LAST', holder);
    await expect(couponService.recordRedemption('LAST', use())).rejects.toMatchObject(LIMIT);
    expect(await usedCount()).toBe(1);
  });

  it('takes a free use for a payment whose own hold ran out', async () => {
    await coupon();
    await couponService.recordRedemption('LAST', use());
    expect(await usedCount()).toBe(1);
  });

  it("refuses a buyer's second paid checkout past the per-person limit, and leaves the count alone", async () => {
    await coupon({ max_uses: null, per_user_limit: 1 });
    const first = use();
    await couponService.recordRedemption('LAST', first);
    await paid(first);
    await expect(couponService.recordRedemption('LAST', use({ userId: first.userId }))).rejects.toThrow('already used');
    expect(await usedCount()).toBe(1);
    // Another person still can, and a failed payment of theirs never counted.
    const other = use();
    await paid(use({ userId: other.userId }), { status: 'FAILED' });
    await couponService.recordRedemption('LAST', other);
    expect(await usedCount()).toBe(2);
  });

  it('counts a guest by email, a cash order as consumed, and skips the check with nobody to count', async () => {
    await coupon({ max_uses: null, per_user_limit: 1 });
    await paid(use({ userId: null, email: 'g@x.com' }), { status: 'PENDING', gateway: 'COD', finalize_state: 'COMPLETE' });
    await expect(couponService.recordRedemption('LAST', use({ userId: null, email: 'G@x.com' }))).rejects.toMatchObject(LIMIT);
    await couponService.recordRedemption('LAST', use({ userId: null }));
    expect(await usedCount()).toBe(1);
  });

  it('is no limit when the coupon was deleted after checkout', async () => {
    await expect(couponService.recordRedemption('GONE', use())).resolves.toBeUndefined();
  });
});
