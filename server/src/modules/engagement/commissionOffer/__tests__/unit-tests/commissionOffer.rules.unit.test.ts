import { computePodFinanceBreakdown, type BreakdownRates } from '@modules/finance/finance/breakdown.math';
import {
  applicableOffers,
  applyDiscount,
  compareOffers,
  discountedQuote,
  discountedVenueCost,
  discountForPod,
  discountOf,
  hasDiscount,
  NO_DISCOUNT,
  NOTHING_WAIVED,
  offerState,
  pickOffersForPod,
  reduceRate,
  shareWaived,
  waivedBetween,
  type BeneficiaryKind,
  type CommissionComponent,
} from '../../commissionOffer.rules';

const RATES: BreakdownRates = {
  gst_percent: 18,
  platform_fee_percent: 5,
  host_commission_percent: 10,
  venue_commission_percent: 20,
  club_admin_percent: 3,
};
const ALL: CommissionComponent[] = ['PLATFORM_FEE', 'HOST_COMMISSION', 'VENUE_COMMISSION', 'CLUB_ADMIN'];

const offer = (over: Partial<{ kind: BeneficiaryKind; user_id: string; venue_id: string | null; discount_pct: number; components: CommissionComponent[]; ends_at: Date; offer_id: string }> = {}) => ({
  offer_id: 'o1',
  member_id: 'm1',
  kind: 'HOST' as BeneficiaryKind,
  user_id: 'host-1',
  venue_id: null as string | null,
  name: 'Diwali',
  discount_pct: 100,
  components: ALL,
  ends_at: new Date('2026-12-31T00:00:00Z'),
  ...over,
});

describe('reducing the rates', () => {
  it('takes the percent off a rate, clamps it, and never goes below zero', () => {
    expect(reduceRate(10, 0)).toBe(10);
    expect(reduceRate(10, 25)).toBe(7.5);
    expect(reduceRate(10, 100)).toBe(0);
    expect(reduceRate(10, 140)).toBe(0);
    expect(reduceRate(10, -5)).toBe(10);
  });

  it('keeps four decimals of an uneven rate', () => {
    expect(reduceRate(3.33, 33)).toBe(2.2311);
  });

  it('reduces only the chosen Duncit lines and never GST', () => {
    const discount = discountOf([offer({ discount_pct: 50, components: ['PLATFORM_FEE', 'VENUE_COMMISSION'] })]);
    expect(applyDiscount(RATES, discount)).toEqual({
      gst_percent: 18,
      platform_fee_percent: 2.5,
      host_commission_percent: 10,
      venue_commission_percent: 10,
      club_admin_percent: 3,
    });
  });

  it('hands the same rates back when there is nothing to take off', () => {
    expect(applyDiscount(RATES, null)).toBe(RATES);
    expect(applyDiscount(RATES, NO_DISCOUNT)).toBe(RATES);
    expect(hasDiscount(undefined)).toBe(false);
  });

  it('takes the best of several offers on each line rather than adding them up', () => {
    expect(
      discountOf([
        offer({ discount_pct: 40, components: ['PLATFORM_FEE', 'HOST_COMMISSION'] }),
        offer({ discount_pct: 70, components: ['HOST_COMMISSION'] }),
      ])
    ).toEqual({ PLATFORM_FEE: 40, HOST_COMMISSION: 70, VENUE_COMMISSION: 0, CLUB_ADMIN: 0 });
  });

  it('ignores a charge it does not know', () => {
    expect(discountOf([{ discount_pct: 100, components: ['GST' as CommissionComponent] }])).toEqual(NO_DISCOUNT);
  });

  it('a free offer on every line leaves Duncit nothing and the split still reconciles', () => {
    const b = computePodFinanceBreakdown(1_000_00, 300_00, applyDiscount(RATES, discountOf([offer()])), { clampVenueToPool: false });
    expect(b.duncit_revenue_paise).toBe(0);
    expect(b.gst_paise).toBe(15254);
    expect(b.gst_paise + b.host_receives_paise + b.venue_receives_paise + b.duncit_revenue_paise).toBe(1_000_00);
    expect(b.venue_receives_paise).toBe(300_00);
  });
});

describe('which offers still belong to a pod', () => {
  const pod = { pod_hosts_id: ['host-1', 'host-2'], venue_id: 'venue-1' };

  it('keeps a host offer while that host is on the pod', () => {
    expect(applicableOffers({ ...pod, commission_offers: [offer({ user_id: 'host-2' })] })).toHaveLength(1);
  });

  it('drops a host offer once the pod is somebody else’s', () => {
    expect(applicableOffers({ ...pod, commission_offers: [offer({ user_id: 'host-9' })] })).toEqual([]);
  });

  it('keeps a venue offer only at that venue', () => {
    const atVenue = offer({ kind: 'VENUE', venue_id: 'venue-1' });
    expect(applicableOffers({ ...pod, commission_offers: [atVenue] })).toHaveLength(1);
    expect(applicableOffers({ ...pod, venue_id: 'venue-2', commission_offers: [atVenue] })).toEqual([]);
    expect(applicableOffers({ ...pod, venue_id: null, commission_offers: [offer({ kind: 'VENUE', venue_id: null })] })).toEqual([]);
  });

  it('answers no discount for a pod from before offers existed', () => {
    expect(discountForPod({})).toEqual(NO_DISCOUNT);
    expect(discountForPod({ commission_offers: null, pod_hosts_id: null })).toEqual(NO_DISCOUNT);
  });
});

describe('re-splitting an agreed venue price', () => {
  const quote = (over: Record<string, unknown> = {}) => ({
    quoted_price: 1000,
    venue_price: 1000,
    gst_pct: 18,
    taxes: 180,
    venue_payout: 1180,
    platform_fee_pct: 10,
    platform_fee: 100,
    total: 1280,
    gst_inclusive: false,
    commission_inclusive: false,
    ...over,
  });

  it('commission on top: the pod pays that much less and the venue is paid the same', () => {
    expect(discountedQuote(quote(), 100)).toMatchObject({ platform_fee: 0, platform_fee_pct: 0, venue_payout: 1180, total: 1180 });
    expect(discountedQuote(quote(), 50)).toMatchObject({ platform_fee: 50, platform_fee_pct: 5, venue_payout: 1180, total: 1230 });
  });

  it('commission inside the price: the venue keeps what Duncit gives up and the pod pays the same', () => {
    const inside = quote({ gst_inclusive: true, commission_inclusive: true, venue_price: 762.71, taxes: 137.29, venue_payout: 900, total: 1000 });
    expect(discountedQuote(inside, 100)).toMatchObject({ platform_fee: 0, venue_payout: 1000, total: 1000 });
  });

  it('reads a hydrated subdocument through toObject, whose own fields do not spread', () => {
    const plain = quote();
    const hydrated = Object.create({ toObject: () => plain, get platform_fee_pct() { return 10; } });
    expect(discountedQuote(hydrated, 100)).toMatchObject({ quoted_price: 1000, venue_payout: 1180, total: 1180 });
  });

  it('leaves a quote alone without a discount or without a commission', () => {
    const q = quote();
    expect(discountedQuote(q, 0)).toBe(q);
    const free = quote({ platform_fee_pct: 0, platform_fee: 0 });
    expect(discountedQuote(free, 100)).toBe(free);
  });

  it.each([
    ['both on top', { gst_inclusive: false, commission_inclusive: false }, { amount: 1180, commissionOnTop: 100 }],
    ['both inside', { gst_inclusive: true, commission_inclusive: true }, { amount: 900, commissionOnTop: 100 }],
    ['GST on top, commission inside', { gst_inclusive: false, commission_inclusive: true }, { amount: 1062, commissionOnTop: 100 }],
  ])('the preview re-splits exactly as the settlement does (%s)', (_name, inclusion, cost) => {
    const stored = quote({ ...inclusion, venue_payout: cost.amount });
    const settled = discountedQuote(stored, 40);
    expect(discountedVenueCost(cost, { discountPct: 40, feePct: 10, gstPct: 18, inclusion })).toEqual({
      amount: settled.venue_payout,
      commissionOnTop: settled.platform_fee,
    });
  });

  it('leaves the legacy rule (no commission beside the price) to the rates', () => {
    const cost = { amount: 500, commissionOnTop: null };
    const opts = { discountPct: 100, feePct: 10, gstPct: 18, inclusion: { gst_inclusive: true, commission_inclusive: true } };
    expect(discountedVenueCost(cost, opts)).toBe(cost);
    const none = { amount: 500, commissionOnTop: 50 };
    expect(discountedVenueCost(none, { ...opts, discountPct: 0 })).toBe(none);
  });
});

describe('a campaign’s state', () => {
  const window = { starts_at: new Date('2026-12-01T00:00:00Z'), ends_at: new Date('2026-12-31T00:00:00Z') };

  it('reads the dates of a published campaign', () => {
    expect(offerState({ status: 'ACTIVE', ...window }, new Date('2026-11-30T00:00:00Z'))).toBe('SCHEDULED');
    expect(offerState({ status: 'ACTIVE', ...window }, window.starts_at)).toBe('RUNNING');
    expect(offerState({ status: 'ACTIVE', ...window }, window.ends_at)).toBe('RUNNING');
    expect(offerState({ status: 'ACTIVE', ...window }, new Date('2027-01-01T00:00:00Z'))).toBe('ENDED');
  });

  it('says the status of any other, whatever the dates', () => {
    const inside = new Date('2026-12-10T00:00:00Z');
    expect(offerState({ status: 'DRAFT', ...window }, inside)).toBe('DRAFT');
    expect(offerState({ status: 'PAUSED', ...window }, inside)).toBe('PAUSED');
    expect(offerState({ status: 'ENDED', ...window }, inside)).toBe('ENDED');
  });
});

describe('the offers one pod takes', () => {
  it('is the one worth most, and the sooner to end on a tie', () => {
    const small = offer({ offer_id: 'small', discount_pct: 20 });
    const big = offer({ offer_id: 'big', discount_pct: 80 });
    expect(pickOffersForPod([small, big]).map((o) => o.offer_id)).toEqual(['big']);
    const later = offer({ offer_id: 'later', ends_at: new Date('2027-01-31T00:00:00Z') });
    const sooner = offer({ offer_id: 'sooner' });
    expect([later, sooner].sort(compareOffers)[0].offer_id).toBe('sooner');
  });

  it('takes the venue’s too when it lowers a line the host’s does not', () => {
    const host = offer({ components: ['HOST_COMMISSION'] });
    const venue = offer({ kind: 'VENUE', venue_id: 'v', offer_id: 'o2', components: ['VENUE_COMMISSION'] });
    expect(pickOffersForPod([venue, host])).toEqual([host, venue]);
  });

  it('never spends a venue’s use that would change nothing', () => {
    const host = offer();
    const venue = offer({ kind: 'VENUE', venue_id: 'v', discount_pct: 50, components: ['VENUE_COMMISSION'] });
    expect(pickOffersForPod([host, venue])).toEqual([host]);
  });

  it('stands on a venue’s alone, and on nothing', () => {
    const venue = offer({ kind: 'VENUE', venue_id: 'v' });
    expect(pickOffersForPod([venue])).toEqual([venue]);
    expect(pickOffersForPod([])).toEqual([]);
  });
});

describe('what an offer cost', () => {
  const lines = (platform: number, host: number, venue: number, club: number) => ({
    platform_fee_amount: platform,
    host_commission_amount: host,
    venue_commission_amount: venue,
    club_admin_amount: club,
  });

  it('is the standard Duncit lines less the discounted ones, the club admin’s apart', () => {
    expect(waivedBetween(lines(40, 30, 20, 10), lines(0, 15, 20, 0))).toEqual({
      platform_fee: 40,
      host_commission: 15,
      venue_commission: 0,
      club_admin: 10,
      duncit_total: 55,
    });
  });

  it('keeps a line that grew as a negative, so the total is what was really given up', () => {
    // The platform fee waived, the host's remainder is bigger and so is a commission nobody waived on it.
    expect(waivedBetween(lines(50, 30, 0, 0), lines(0, 35, 0, 0))).toMatchObject({ host_commission: -5, duncit_total: 45 });
  });

  it('shares each line with the offer that gave most on it, and the shares add up', () => {
    const host = { discount_pct: 50, components: ['PLATFORM_FEE', 'VENUE_COMMISSION'] as CommissionComponent[] };
    const venue = { discount_pct: 100, components: ['VENUE_COMMISSION'] as CommissionComponent[] };
    const waived = { platform_fee: 25, host_commission: -2, venue_commission: 40, club_admin: 0, duncit_total: 63 };
    const [a, b] = shareWaived([host, venue], waived);
    expect(a).toEqual({ platform_fee: 25, host_commission: -2, venue_commission: 0, club_admin: 0, duncit_total: 23 });
    expect(b).toEqual({ ...NOTHING_WAIVED, venue_commission: 40, duncit_total: 40 });
    expect(a.duncit_total + b.duncit_total).toBe(waived.duncit_total);
  });

  it('shares nothing between no offers', () => {
    expect(shareWaived([], { ...NOTHING_WAIVED, platform_fee: 5 })).toEqual([]);
  });
});
