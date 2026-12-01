/**
 * Money > Incentives (Analytics `INCENTIVES`) against a real database: pods on
 * a commission offer (a host's and a venue's on one pod being one pod), what
 * the offers cost once pods settle, smart incentives shown and booked, printed
 * gift cards in coins, gift card orders and the membership list.
 */
import { Types } from 'mongoose';
import {
  CommissionOfferMemberModel,
  CommissionOfferModel,
  CommissionOfferUsageModel,
} from '@modules/engagement/commissionOffer/commissionOffer.model';
import { SmartIncentiveOfferModel } from '@modules/engagement/smartIncentive/smartIncentive.model';
import { MembershipNewsSubscriberModel } from '@modules/engagement/membership/membership.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import {
  PhysicalGiftCardBatchModel,
  PhysicalGiftCardEventModel,
  PhysicalGiftCardModel,
} from '@modules/finance/physicalGiftCard/physicalGiftCard.model';
import { GiftCardOrderModel } from '@modules/finance/giftcardOrder/giftCardOrder.model';
import { incentivesAnalytics } from '../../entity/incentives.analytics';
import { resolvePeriod, resolveWindow } from '../../entity/window';
import { total, type EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const ahead = (days: number) => new Date(NOW.getTime() + days * DAY);
const window = resolveWindow(30, NOW);

let seq = 0;
const nextId = (prefix: string) => {
  seq += 1;
  return `${prefix}_${seq}`;
};
const oid = () => new Types.ObjectId();

const SPRING = oid();
const FREE = oid();
const DRAFT = oid();
const GONE = oid();
const PODS = { both: oid(), host: oid(), reserved: oid(), released: oid(), orphan: oid(), before: oid() };

interface Use {
  offer: Types.ObjectId;
  kind: 'HOST' | 'VENUE';
  pod: Types.ObjectId;
  status: 'RESERVED' | 'REDEEMED' | 'RELEASED';
  reserved: Date;
  at?: Date;
  revenue?: number;
  waived?: [number, number, number, number];
}

/** `waived` is the platform fee, the two commissions and the club admin's cut; Duncit's own is the first three. */
const use = ({ offer, kind, pod, status, reserved, at, revenue = 0, waived = [0, 0, 0, 0] }: Use) => ({
  offer_id: offer,
  member_id: oid(),
  kind,
  pod_id: pod,
  status,
  live: status !== 'RELEASED',
  reserved_at: reserved,
  settled_at: status === 'REDEEMED' ? at : null,
  released_at: status === 'RELEASED' ? at : null,
  pod_revenue: revenue,
  waived_platform_fee: waived[0],
  waived_host_commission: waived[1],
  waived_venue_commission: waived[2],
  waived_club_admin: waived[3],
  waived_duncit: waived[0] + waived[1] + waived[2],
});

const HOST_1 = oid();
const VENUE_1 = oid();
const member = (offer: Types.ObjectId, kind: string, who: Types.ObjectId, added: Date, status = 'ACTIVE') => ({
  offer_id: offer,
  kind,
  user_id: kind === 'HOST' ? who : HOST_1,
  venue_id: kind === 'VENUE' ? who : null,
  status,
  added_at: added,
});

const offer = (_id: Types.ObjectId, name: string, discount_pct: number, status: string, from: Date, to: Date) => ({
  _id,
  name,
  discount_pct,
  status,
  starts_at: from,
  ends_at: to,
});

const booking = (amount: number, at: Date, status = 'SUCCESS') => ({
  payment_id: nextId('DPAY'),
  status,
  total: 400,
  smart_incentive_amount: amount,
  created_at: at,
});

const smartOffer = (at: Date) => ({ user_id: oid(), pod_id: oid(), discount_pct: 10, created_at: at });
const card = (coins: number, status: string, expires: Date) => ({
  card_number: nextId('card'),
  passcode: '1234567890123456',
  coins,
  status,
  expires_at: expires,
});
const cardEvent = (type: string, coins: number, at: Date) => ({ card_id: oid(), type, coins, created_at: at });
const order = (mode: string, payment_status: string, paid: Date | null) => ({
  order_no: nextId('GCO'),
  payment_id: nextId('pay'),
  delivery_mode: mode,
  payment_status,
  paid_at: paid,
});

async function seedOffers() {
  await CommissionOfferModel.collection.insertMany([
    offer(SPRING, 'Spring hosts', 50, 'ACTIVE', ago(20), ahead(10)),
    offer(FREE, 'Free first pod', 100, 'ACTIVE', ago(60), ago(5)),
    offer(DRAFT, 'Not out yet', 20, 'DRAFT', ago(1), ahead(10)),
  ]);
  await CommissionOfferMemberModel.collection.insertMany([
    member(SPRING, 'HOST', HOST_1, ago(10)),
    member(SPRING, 'VENUE', VENUE_1, ago(9)),
    // The same host on a second offer: a second place given, still one host.
    member(FREE, 'HOST', HOST_1, ago(40)),
    member(SPRING, 'HOST', oid(), ago(8), 'REMOVED'),
    member(FREE, 'HOST', oid(), ago(70)),
  ]);
  await CommissionOfferUsageModel.collection.insertMany([
    // One pod on a host's and a venue's offer of the same campaign: its takings count once.
    use({ offer: SPRING, kind: 'HOST', pod: PODS.both, status: 'REDEEMED', reserved: ago(12), at: ago(4), revenue: 2000, waived: [60, 100.5, 0, 25] }),
    use({ offer: SPRING, kind: 'VENUE', pod: PODS.both, status: 'REDEEMED', reserved: ago(12), at: ago(4), revenue: 2000, waived: [0, 0, 40, 0] }),
    // With the platform fee waived, a commission the offer left alone can grow.
    use({ offer: FREE, kind: 'HOST', pod: PODS.host, status: 'REDEEMED', reserved: ago(35), at: ago(3), revenue: 1000, waived: [100, 0, -50, 0] }),
    use({ offer: SPRING, kind: 'HOST', pod: PODS.reserved, status: 'RESERVED', reserved: ago(2) }),
    use({ offer: SPRING, kind: 'HOST', pod: PODS.released, status: 'RELEASED', reserved: ago(6), at: ago(5) }),
    use({ offer: GONE, kind: 'VENUE', pod: PODS.orphan, status: 'REDEEMED', reserved: ago(8), at: ago(2), revenue: 10, waived: [5, 0, 0, 0] }),
    use({ offer: FREE, kind: 'HOST', pod: PODS.before, status: 'REDEEMED', reserved: ago(50), at: ago(40), revenue: 500, waived: [30, 0, 0, 0] }),
    use({ offer: FREE, kind: 'HOST', pod: oid(), status: 'REDEEMED', reserved: ago(90), at: ago(70), revenue: 9000, waived: [900, 0, 0, 0] }),
  ]);
}

async function seedRest() {
  await Promise.all([
    SmartIncentiveOfferModel.collection.insertMany([ago(1), ago(2), ago(3), ago(4), ago(41), ago(70)].map(smartOffer)),
    PaymentModel.collection.insertMany([
      booking(40.4, ago(2)),
      booking(20, ago(40)),
      booking(99, ago(70)),
      // A refunded booking is no conversion, and nor is one that took no offer.
      booking(70, ago(2), 'REFUNDED'),
      booking(0, ago(2)),
    ]),
    PhysicalGiftCardEventModel.collection.insertMany([
      cardEvent('GENERATED', 200, ago(3)),
      cardEvent('GENERATED', 100, ago(3)),
      cardEvent('REDEEMED', 100, ago(1)),
      cardEvent('VOIDED', 100, ago(1)),
      cardEvent('GENERATED', 50, ago(40)),
      cardEvent('REDEEMED', 25, ago(40)),
      cardEvent('GENERATED', 5000, ago(70)),
    ]),
    PhysicalGiftCardModel.collection.insertMany([
      card(200, 'ACTIVE', ahead(100)),
      card(60, 'ACTIVE', ago(1)),
      card(100, 'REDEEMED', ahead(100)),
      card(100, 'VOID', ago(1)),
    ]),
    PhysicalGiftCardBatchModel.collection.insertMany([
      { label: 'Order 1', coins: 100, quantity: 2, assigned: false, order_id: oid(), created_at: ago(3) },
      { label: 'Winners', coins: 50, quantity: 3, assigned: true, order_id: null, created_at: ago(4) },
      { label: 'Stall', coins: 10, quantity: 10, assigned: false, created_at: ago(5) },
      { label: 'Old', coins: 500, quantity: 10, assigned: false, order_id: null, created_at: ago(40) },
    ]),
    GiftCardOrderModel.collection.insertMany([
      order('DIGITAL', 'PAID', ago(1)),
      order('PHYSICAL', 'PAID', ago(2)),
      order('PHYSICAL', 'PAID', ago(3)),
      order('DIGITAL', 'PAID', ago(40)),
      order('DIGITAL', 'PENDING', null),
      order('PHYSICAL', 'REFUNDED', ago(2)),
    ]),
    MembershipNewsSubscriberModel.collection.insertMany(
      [ago(1), ago(2), ago(40), ago(70)].map((created_at) => ({ user_id: oid(), email: `${nextId('m')}@private.example`, created_at }))
    ),
  ]);
}

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((item) => item.key === key)?.slices ?? []).map((s) => [s.key, s.value]));
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  total(page.trends.find((item) => item.key === trendKey)?.series.find((line) => line.key === key)?.values ?? []);

describe('incentivesAnalytics', () => {
  describe('with offers out', () => {
    let page: EntityAnalyticsSections;

    beforeEach(async () => {
      await seedOffers();
      await seedRest();
      page = await incentivesAnalytics(window);
    });

    it('counts each pod on an offer once, and never one whose use was given back', () => {
      expect(kpi(page, 'inc_offer_pods')).toMatchObject({ value: 3, previous: 2 });
      expect(slices(page, 'inc_use_status')).toEqual({ RESERVED: 1, REDEEMED: 3, RELEASED: 1 });
      expect(kpi(page, 'inc_offers_running')).toMatchObject({ value: 1, previous: null });
    });

    it('counts places given in the period, and the different hosts and venues holding one now', () => {
      expect(kpi(page, 'inc_members_added')).toMatchObject({ value: 2, previous: 1 });
      expect(slices(page, 'inc_members_by_kind')).toEqual({ HOST: 2, VENUE: 1 });
    });

    it('adds up what Duncit gave up on the pods that settled, a charge that grew taken off', () => {
      expect(kpi(page, 'inc_waived')).toMatchObject({ value: 256, previous: 30, format: 'CURRENCY', higher_is_better: false });
      // The venue commission's 40 less the 50 that grew reads as none.
      expect(slices(page, 'inc_waived_lines')).toEqual({ PLATFORM_FEE: 165, HOST_COMMISSION: 101, VENUE_COMMISSION: 0, CLUB_ADMIN: 25 });
    });

    it('reads smart incentives shown, booked and what they took off, refunds left out', () => {
      expect(kpi(page, 'inc_smart_shown')).toMatchObject({ value: 4, previous: 1 });
      expect(kpi(page, 'inc_smart_conversion')).toMatchObject({ value: 25, previous: 100, format: 'PERCENT' });
      expect(kpi(page, 'inc_smart_discount')).toMatchObject({ value: 40, previous: 20, format: 'CURRENCY' });
    });

    it('counts printed gift cards in coins, by where each coin is and who it was printed for', () => {
      expect(kpi(page, 'inc_printed_coins')).toMatchObject({ value: 300, previous: 50, format: 'COUNT' });
      expect(kpi(page, 'inc_printed_redeemed')).toMatchObject({ value: 100, previous: 25 });
      expect(kpi(page, 'inc_printed_outstanding')).toMatchObject({ value: 200, previous: null });
      expect(slices(page, 'inc_printed_state')).toEqual({ ACTIVE: 200, REDEEMED: 100, EXPIRED: 60, VOID: 100 });
      expect(slices(page, 'inc_printed_for')).toEqual({ ORDER: 200, MEMBERS: 150, HANDED_OUT: 100 });
    });

    it('counts paid gift card orders and new membership subscribers', () => {
      expect(kpi(page, 'inc_card_orders')).toMatchObject({ value: 3, previous: 1 });
      expect(slices(page, 'inc_orders_by_mode')).toEqual({ DIGITAL: 1, PHYSICAL: 2 });
      expect(kpi(page, 'inc_news_subscribers')).toMatchObject({ value: 2, previous: 1 });
    });

    it('draws each stream on the days it happened', () => {
      expect(seriesTotal(page, 'inc_offers', 'inc_offer_pods')).toBe(3);
      expect(seriesTotal(page, 'inc_offers', 'inc_offers_settled')).toBe(3);
      expect(seriesTotal(page, 'inc_offers', 'inc_offers_released')).toBe(1);
      expect(seriesTotal(page, 'inc_cost', 'inc_waived')).toBeCloseTo(255.5);
      expect(seriesTotal(page, 'inc_cost', 'inc_smart_discount')).toBeCloseTo(40.4);
      expect(seriesTotal(page, 'inc_smart', 'inc_smart_shown')).toBe(4);
      expect(seriesTotal(page, 'inc_smart', 'inc_smart_bookings')).toBe(1);
    });

    it('ranks offers by what they cost, a pod’s takings counted once', () => {
      const rows = page.leaderboard?.rows ?? [];
      expect(rows.map((row) => [row.name, row.caption, row.values])).toEqual([
        ['Spring hosts', '50%', [201, 1, 2000, 2]],
        ['Free first pod', '100%', [50, 1, 1000, 2]],
        ['', null, [5, 1, 10, 0]],
      ]);
      expect(rows[0].link).toEqual({ surface: 'loyalty', path: `/commission-offers/${SPRING.toHexString()}` });
    });

    it('carries no passcode and no subscriber', () => {
      const sent = JSON.stringify(page);
      expect(sent).not.toContain('1234567890123456');
      expect(sent).not.toContain('private.example');
    });

    it('links every widget to the Loyalty or Admin console', () => {
      const widgets = [...page.kpis, ...page.trends, ...page.breakdowns];
      expect(page.link).toEqual({ surface: 'loyalty', path: '/commission-offers/dashboard' });
      expect(widgets.filter((item) => item.link && 'surface' in item.link)).toHaveLength(widgets.length);
      expect(kpi(page, 'inc_news_subscribers')?.link).toEqual({ surface: 'admin', path: '/membership/subscribers' });
    });
  });

  it('compares with the same dates a year earlier, never with the months between', async () => {
    await seedOffers();
    await seedRest();
    await CommissionOfferUsageModel.collection.insertOne(
      use({ offer: FREE, kind: 'HOST', pod: oid(), status: 'REDEEMED', reserved: ago(375), at: ago(370), revenue: 100, waived: [12, 0, 0, 0] })
    );
    const page = await incentivesAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));
    expect(kpi(page, 'inc_waived')).toMatchObject({ value: 256, previous: 12 });
    expect(kpi(page, 'inc_offer_pods')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'inc_smart_shown')).toMatchObject({ value: 4, previous: 0 });
  });

  it('reads an empty database as zeroes', async () => {
    const page = await incentivesAnalytics(window);
    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.every((item) => item.value === 0 && (item.previous ?? 0) === 0)).toBe(true);
    expect(page.breakdowns.flatMap((item) => item.slices).every((slice) => slice.value === 0)).toBe(true);
    expect(page.trends.flatMap((item) => item.series).every((line) => total(line.values) === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
