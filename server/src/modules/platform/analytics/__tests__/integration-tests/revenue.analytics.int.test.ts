/**
 * Analytics › Revenue & Finance against a real database: settled money in the
 * rows of the earnings split (Duncit's commission and fees without the club
 * admin's cut, GST apart as the government's), rented-item payouts, and the pet
 * store's takings kept apart from the pod shop's.
 */
import { Types } from 'mongoose';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { revenueAnalytics } from '../../entity/revenue.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const window = resolveWindow(30, NOW);
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);

let serial = 0;
const release = (kind: string, reviewedDaysAgo: number, amount: number, over: Record<string, unknown> = {}) => {
  serial += 1;
  return {
    release_id: `REL-${serial}`,
    kind,
    status: 'APPROVED',
    pod_id: new Types.ObjectId(),
    amount_requested: amount,
    approved_amount: null,
    reviewed_at: ago(reviewedDaysAgo),
    requested_at: ago(reviewedDaysAgo + 1),
    ...over,
  };
};

const payment = (target_type: string | null, total: number, over: Record<string, unknown> = {}) => {
  serial += 1;
  return {
    payment_id: `PAY-${serial}`,
    user_id: new Types.ObjectId(),
    user_email: `p${serial}@example.com`,
    target_type,
    total,
    gst_amount: 0,
    gateway: 'RAZORPAY',
    status: 'SUCCESS',
    created_at: ago(3),
    metadata: {},
    ...over,
  };
};

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(page.breakdowns.find((b) => b.key === key)?.slices.map((s) => [s.key, s.value]) ?? []);

describe('revenueAnalytics', () => {
  beforeEach(async () => {
    await PaymentReleaseModel.collection.insertMany([
      release('HOST_PAYMENT', 2, 600, {
        approved_amount: 500,
        breakdown: { version: 2, duncit_revenue: 150, club_admin_amount: 30, gst_amount: 90 },
      }),
      release('HOST_PAYMENT', 3, 100, { breakdown: { version: 3, duncit_revenue: 80, gst_amount: 20 } }),
      // Settled before the waterfall: only the host-side share was kept.
      release('HOST_PAYMENT', 4, 50, { breakdown: { version: 1, duncit_revenue: 999, duncit_amount: 40, gst_amount: 5 } }),
      // The same pod-level totals are stamped on the other sides' releases; they are not counted again.
      release('CLUB_ADMIN', 2, 30, { breakdown: { version: 2, duncit_revenue: 150, club_admin_amount: 30, gst_amount: 90 } }),
      release('VENUE_BILLING', 2, 300, { breakdown: { version: 2, duncit_revenue: 150, club_admin_amount: 30, gst_amount: 0 } }),
      release('VENUE_RENTAL', 2, 200),
      release('ECOMM_PAYMENT', 2, 75),
      // Waiting, and approved in the period before.
      release('HOST_PAYMENT', 1, 700, { status: 'PENDING', breakdown: { version: 2, duncit_revenue: 70, gst_amount: 70 } }),
      release('HOST_PAYMENT', 40, 10, { breakdown: { version: 2, duncit_revenue: 10, club_admin_amount: 4, gst_amount: 2 } }),
    ]);
    await PaymentModel.collection.insertMany([
      payment('POD', 1000, { gst_amount: 152 }),
      payment('PRODUCT', 200),
      payment('PRODUCT', 300, { metadata: { store: { channel: 'PET_STORE' } } }),
      payment('GIFT_CARD', 500, { status: 'REFUNDED' }),
      payment(null, 40),
      payment('POD', 9000, { status: 'FAILED' }),
      payment('POD', 100, { created_at: ago(40) }),
    ]);
  });

  it('reports Duncit commission and fees without the club admin cut or GST', async () => {
    const page = await revenueAnalytics(window);

    // (150 − 30) + 80 + 40, and 10 − 4 in the period before.
    expect(kpi(page, 'fin_duncit_revenue')).toMatchObject({ value: 240, previous: 6, format: 'CURRENCY' });
    expect(kpi(page, 'fin_gst')).toMatchObject({ value: 152, previous: 0 });
    const duncit = page.trends.find((t) => t.key === 'fin_payouts')?.series.find((s) => s.key === 'fin_duncit_revenue');
    expect(duncit?.values.reduce((sum, value) => sum + value, 0)).toBe(240);
  });

  it('splits settled money into rows that do not overlap, rented items and GST included', async () => {
    const page = await revenueAnalytics(window);

    expect(slices(page, 'fin_payout_split')).toEqual({
      HOST_PAYMENT: 650,
      VENUE_BILLING: 300,
      CLUB_ADMIN: 30,
      DUNCIT: 240,
      GOVT_GST: 115,
      VENUE_RENTAL: 200,
      ECOMM_PAYMENT: 75,
    });
    expect(kpi(page, 'fin_payouts_released')?.value).toBe(1255);
    expect(kpi(page, 'fin_payouts_pending')).toMatchObject({ value: 700, previous: null });
  });

  it('has a row for every kind of payout there is', async () => {
    const page = await revenueAnalytics(window);

    const kinds: string[] = PaymentReleaseModel.schema.path('kind').options.enum;
    expect(Object.keys(slices(page, 'fin_payout_split'))).toEqual(expect.arrayContaining(kinds));
  });

  it('keeps the pet store apart from the pod shop', async () => {
    const page = await revenueAnalytics(window);

    expect(slices(page, 'fin_by_purpose')).toEqual({ POD: 1000, PRODUCT: 200, PET_STORE: 300, GIFT_CARD: 500, OTHER: 40 });
    expect(kpi(page, 'fin_collected')).toMatchObject({ value: 2040, previous: 100 });
  });

  it('reads zero everywhere with no payments', async () => {
    await Promise.all([PaymentModel.collection.deleteMany({}), PaymentReleaseModel.collection.deleteMany({})]);
    const page = await revenueAnalytics(window);

    expect(page.kpis.every((k) => k.value === 0)).toBe(true);
    expect(Object.values(slices(page, 'fin_payout_split')).every((value) => value === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
