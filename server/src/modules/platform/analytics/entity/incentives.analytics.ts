import { BENEFICIARY_KINDS, COMMISSION_COMPONENTS, offerState } from '@modules/engagement/commissionOffer/commissionOffer.rules';
import { GIFT_CARD_DELIVERY_MODES } from '@modules/finance/giftcardOrder/giftCardOrder.model';
import { consoleLink } from './links';
import { countOf, splitPeriod } from './aggregates';
import { distinctSeries, type AnalyticsWindow } from './window';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  pct,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsFormat,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  costliestOffers,
  loadIncentiveDays,
  loadIncentiveMix,
  loadIncentivesNow,
  offerDetails,
  USAGE_STATUSES,
  type CoinRow,
  type OfferRow,
  type PodDay,
} from './incentives.data';

/**
 * Analytics > Money > Incentives — the offers that cost money and what they
 * bring: commission offers given to hosts and venues, the smart incentives
 * members unlock, printed gift cards, gift card orders and the membership
 * list. Commission offers are paid for by Duncit, smart incentives by the
 * hosts who chose them, so the two are drawn side by side and never added.
 * Coins, referrals and virtual gift cards have their own page.
 */

const OFFERS = consoleLink('loyalty', '/commission-offers/dashboard');
const ALL_OFFERS = consoleLink('loyalty', '/commission-offers/all');
const OFFER_PODS = consoleLink('loyalty', '/commission-offers/pods');
const SMART = consoleLink('loyalty', '/smart-incentive/dashboard');
const PRINTED = consoleLink('loyalty', '/gift-cards/physical/dashboard');
const PRINTED_HISTORY = consoleLink('loyalty', '/gift-cards/physical/history');
const PRINTED_BATCHES = consoleLink('loyalty', '/gift-cards/physical/batches');
const CARD_ORDERS = consoleLink('loyalty', '/gift-cards/orders');
const SUBSCRIBERS = consoleLink('admin', '/membership/subscribers');

const MONEY: AnalyticsFormat = 'CURRENCY';
const CARD_STATES = ['ACTIVE', 'REDEEMED', 'EXPIRED', 'VOID'] as const;
const BATCH_SOURCES = ['ORDER', 'MEMBERS', 'HANDED_OUT'] as const;

type Days = Awaited<ReturnType<typeof loadIncentiveDays>>;
type Position = Awaited<ReturnType<typeof loadIncentivesNow>>;
type Mix = Awaited<ReturnType<typeof loadIncentiveMix>>;

/** Pods, each counted once: on the line once a step, in a period's total once. */
function podStream(rows: readonly PodDay[], window: AnalyticsWindow) {
  const pods = rows.map(({ _id }) => ({ day: _id.day, id: _id.pod.toHexString(), current: _id.current }));
  const current = pods.filter((row) => row.current);
  const previous = pods.filter((row) => !row.current);
  return {
    series: distinctSeries(current, window),
    now: new Set(current.map((row) => row.id)).size,
    before: new Set(previous.map((row) => row.id)).size,
  };
}

/** Each stream as this period's line plus both periods' totals. */
const streamsOf = (days: Days, window: AnalyticsWindow) => ({
  taken: podStream(days.taken, window),
  settled: podStream(days.settled, window),
  released: podStream(days.released, window),
  waived: splitPeriod(days.waived, window, countOf),
  members: splitPeriod(days.members, window, countOf),
  shown: splitPeriod(days.shown, window, countOf),
  bookings: splitPeriod(days.bookings, window, countOf),
  discount: splitPeriod(days.bookings, window, (row) => row.amount),
  printed: splitPeriod(days.printed, window, countOf),
  redeemed: splitPeriod(days.printed, window, (row) => row.redeemed),
  orders: splitPeriod(days.orders, window, countOf),
  news: splitPeriod(days.news, window, countOf),
});
type Streams = ReturnType<typeof streamsOf>;

/** Each tile's value for one period — computed identically for both periods. */
const figuresOf = (streams: Streams, period: 'now' | 'before') => ({
  pods: streams.taken[period],
  members: streams.members[period],
  waived: Math.round(streams.waived[period]),
  shown: streams.shown[period],
  conversion: pct(streams.bookings[period], streams.shown[period]),
  discount: Math.round(streams.discount[period]),
  printed: streams.printed[period],
  redeemed: streams.redeemed[period],
  orders: streams.orders[period],
  news: streams.news[period],
});

const coinsBy = (rows: readonly CoinRow[]) => new Map(rows.map((row) => [row._id, row.coins]));

function incentiveKpis(streams: Streams, position: Position, now: Date): AnalyticsKpi[] {
  const current = figuresOf(streams, 'now');
  const was = figuresOf(streams, 'before');
  const running = position.offers.filter((offer) => offerState(offer, now) === 'RUNNING').length;
  const outstanding = coinsBy(position.cards).get('ACTIVE') ?? 0;
  const cost = { format: MONEY, higherIsBetter: false };
  return [
    kpi('inc_offer_pods', current.pods, was.pods, { link: OFFER_PODS }),
    kpi('inc_members_added', current.members, was.members, { link: ALL_OFFERS }),
    kpi('inc_waived', current.waived, was.waived, { ...cost, link: OFFERS }),
    kpi('inc_offers_running', running, null, { link: ALL_OFFERS }),
    kpi('inc_smart_shown', current.shown, was.shown, { link: SMART }),
    kpi('inc_smart_conversion', current.conversion, was.conversion, { format: 'PERCENT', link: SMART }),
    kpi('inc_smart_discount', current.discount, was.discount, { ...cost, link: SMART }),
    kpi('inc_printed_coins', current.printed, was.printed, { link: PRINTED_HISTORY }),
    kpi('inc_printed_redeemed', current.redeemed, was.redeemed, { link: PRINTED_HISTORY }),
    kpi('inc_printed_outstanding', outstanding, null, { link: PRINTED }),
    kpi('inc_card_orders', current.orders, was.orders, { link: CARD_ORDERS }),
    kpi('inc_news_subscribers', current.news, was.news, { link: SUBSCRIBERS }),
  ];
}

function incentiveTrends(streams: Streams, window: AnalyticsWindow): AnalyticsTrend[] {
  const offers = [
    { key: 'inc_offer_pods', values: streams.taken.series },
    { key: 'inc_offers_settled', values: streams.settled.series },
    { key: 'inc_offers_released', values: streams.released.series },
  ];
  const cost = [
    { key: 'inc_waived', values: streams.waived.series },
    { key: 'inc_smart_discount', values: streams.discount.series },
  ];
  const smart = [
    { key: 'inc_smart_shown', values: streams.shown.series },
    { key: 'inc_smart_bookings', values: streams.bookings.series },
  ];
  return [
    trend('inc_offers', window, offers, 'COUNT', OFFER_PODS),
    trend('inc_cost', window, cost, MONEY, OFFERS),
    trend('inc_smart', window, smart, 'COUNT', SMART),
  ];
}

function incentiveBreakdowns(mix: Mix, position: Position): AnalyticsBreakdown[] {
  const lines = new Map(COMMISSION_COMPONENTS.map((line) => [line, Math.max(0, Math.round(mix.waived[line]))]));
  return [
    breakdown('inc_waived_lines', fixedSlices(COMMISSION_COMPONENTS, lines), { format: MONEY, link: OFFERS }),
    breakdown('inc_use_status', fixedSlices(USAGE_STATUSES, countMap(mix.uses)), { ordered: true, link: OFFER_PODS }),
    breakdown('inc_members_by_kind', fixedSlices(BENEFICIARY_KINDS, countMap(position.members)), {
      scope: 'ALL_TIME',
      link: ALL_OFFERS,
    }),
    breakdown('inc_printed_state', fixedSlices(CARD_STATES, coinsBy(position.cards)), {
      scope: 'ALL_TIME',
      ordered: true,
      link: PRINTED,
    }),
    breakdown('inc_printed_for', fixedSlices(BATCH_SOURCES, coinsBy(mix.batches)), { link: PRINTED_BATCHES }),
    breakdown('inc_orders_by_mode', fixedSlices(GIFT_CARD_DELIVERY_MODES, countMap(mix.orders)), { link: CARD_ORDERS }),
  ];
}

/** The offers that cost Duncit most in the period, beside what their pods took. */
async function offerLeaderboard(rows: readonly OfferRow[]): Promise<AnalyticsLeaderboard> {
  const details = await offerDetails(rows.map((row) => row._id));
  return {
    key: 'inc_top_offers',
    columns: [
      { key: 'inc_col_waived', format: MONEY },
      { key: 'inc_col_pods', format: 'COUNT' },
      { key: 'inc_col_revenue', format: MONEY },
      { key: 'inc_col_members', format: 'COUNT' },
    ],
    rows: rows.map((row) => {
      const id = row._id.toHexString();
      const offer = details.offers.get(id);
      return {
        id,
        name: offer?.name ?? '',
        caption: offer ? `${offer.discount_pct}%` : null,
        values: [Math.round(row.waived), row.pods, Math.round(row.revenue), details.members.get(id) ?? 0],
        link: consoleLink('loyalty', `/commission-offers/${id}`),
      };
    }),
    link: ALL_OFFERS,
  };
}

export async function incentivesAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const now = new Date();
  const [days, position, mix, offers] = await Promise.all([
    loadIncentiveDays(window),
    loadIncentivesNow(now),
    loadIncentiveMix(window.from, window.to),
    costliestOffers(window.from, window.to),
  ]);
  const streams = streamsOf(days, window);
  return linkEverything(
    {
      kpis: incentiveKpis(streams, position, now),
      trends: incentiveTrends(streams, window),
      breakdowns: incentiveBreakdowns(mix, position),
      leaderboard: await offerLeaderboard(offers),
    },
    OFFERS
  );
}
