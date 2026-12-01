import { RENTAL_BOOKING_STATUSES } from '@modules/venues/venueRental/rentalBooking.model';
import { RENTAL_REFUND_STATES, rentalRefundState } from '@modules/venues/venueRental/rentalRefundState';
import { FOOD_ORDER_STATUSES } from '@modules/venues/venueFood/venueFoodOrder.model';
import { rupees } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { EVENT_REQUEST_STATUSES } from '@modules/venues/eventRequest/eventRequest.model';
import { VENUE_KIT_INTEREST_STATUSES } from '@modules/venues/venueKit/venueKit.model';
import { consoleLink } from './links';
import { countOf, splitPeriod, sumBy, type PeriodDayKey, type Tally } from './aggregates';
import type { AnalyticsWindow } from './window';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  pct,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  foodDays,
  foodStatuses,
  kitDays,
  kitStatuses,
  money,
  offerDays,
  refundsWaiting,
  rentalCombos,
  rentalDays,
  requestDays,
  requestStatuses,
  subscriberDays,
  topVenues,
  type RentalCombo,
  type VenueFigures,
} from './venueServices.data';

/**
 * Analytics > Venue Services: what venues sell and answer beyond their slots.
 * Rented items and food orders, the offers hosts send them, the events members
 * ask them for, the Venue Kit and the people who follow them.
 */

const PAGE = consoleLink('venues', '/venues');
const RENTALS = consoleLink('finance', '/rented-items');
const REQUESTS = consoleLink('venues', '/event-requests');
const KIT = consoleLink('venues', '/venue-kit');
// Every offer a venue answers is a row in the pod audit trail, which Pod Monitoring lists.
const OFFERS = consoleLink('pods', '/pod-monitoring');

const OFFER_OUTCOMES = ['ACCEPTED', 'DECLINED', 'EXPIRED'] as const;

async function loadTotals(window: AnalyticsWindow) {
  const [rentals, food, offers, requests, kit, subscribers] = await Promise.all([
    rentalDays(window),
    foodDays(window),
    offerDays(window),
    requestDays(window),
    kitDays(window),
    subscriberDays(window),
  ]);
  const split = <T extends { _id: PeriodDayKey }>(rows: readonly T[], valueOf: (row: T) => number) =>
    splitPeriod(rows, window, valueOf);
  return {
    rentals: split(rentals, countOf),
    rent: split(rentals, (row) => row.rent),
    food: split(food, (row) => row.orders),
    sales: split(food, (row) => rupees(row.sales_paise)),
    cancelled: split(food, (row) => row.cancelled),
    coupons: split(food, (row) => row.coupon_orders),
    offers: split(offers, (row) => row.made),
    accepted: split(offers, (row) => row.accepted),
    declined: split(offers, (row) => row.declined),
    expired: split(offers, (row) => row.expired),
    closed: split(offers, (row) => row.accepted + row.declined + row.expired),
    requests: split(requests, countOf),
    kit: split(kit, countOf),
    subscribers: split(subscribers, countOf),
  };
}

type Totals = Awaited<ReturnType<typeof loadTotals>>;

function serviceKpis(totals: Totals, waiting: number): AnalyticsKpi[] {
  const { rentals, rent, food, sales, cancelled, coupons, offers, accepted, closed, requests, kit, subscribers } = totals;
  return [
    kpi('vsv_rentals', rentals.now, rentals.before, { link: RENTALS }),
    kpi('vsv_rental_income', money(rent.now), money(rent.before), { format: 'CURRENCY', link: RENTALS }),
    kpi('vsv_refunds_waiting', waiting, null, { higherIsBetter: false, link: RENTALS }),
    kpi('vsv_food_orders', food.now, food.before),
    kpi('vsv_food_sales', money(sales.now), money(sales.before), { format: 'CURRENCY' }),
    kpi('vsv_food_cancel_rate', pct(cancelled.now, food.now), pct(cancelled.before, food.before), {
      format: 'PERCENT',
      higherIsBetter: false,
    }),
    kpi('vsv_coupon_orders', coupons.now, coupons.before),
    kpi('vsv_offers_made', offers.now, offers.before, { link: OFFERS }),
    kpi('vsv_offer_accept_rate', pct(accepted.now, closed.now), pct(accepted.before, closed.before), {
      format: 'PERCENT',
      link: OFFERS,
    }),
    kpi('vsv_event_requests', requests.now, requests.before, { link: REQUESTS }),
    kpi('vsv_kit_interests', kit.now, kit.before, { link: KIT }),
    kpi('vsv_subscribers', subscribers.now, subscribers.before),
  ];
}

function serviceTrends(totals: Totals, window: AnalyticsWindow): AnalyticsTrend[] {
  const sales = [
    { key: 'vsv_rental_income', values: totals.rent.series.map(money) },
    { key: 'vsv_food_sales', values: totals.sales.series.map(money) },
  ];
  const orders = [
    { key: 'vsv_rentals', values: totals.rentals.series },
    { key: 'vsv_food_orders', values: totals.food.series },
    { key: 'vsv_subscribers', values: totals.subscribers.series },
  ];
  const asked = [
    { key: 'vsv_offers_made', values: totals.offers.series },
    { key: 'vsv_event_requests', values: totals.requests.series },
    { key: 'vsv_kit_interests', values: totals.kit.series },
  ];
  return [
    trend('vsv_money', window, sales, 'CURRENCY'),
    trend('vsv_orders', window, orders),
    trend('vsv_requests', window, asked, 'COUNT', REQUESTS),
  ];
}

interface BreakdownInput {
  totals: Totals;
  combos: readonly RentalCombo[];
  food: readonly Tally[];
  requests: readonly Tally[];
  kit: readonly Tally[];
}

function serviceBreakdowns({ totals, combos, food, requests, kit }: BreakdownInput): AnalyticsBreakdown[] {
  const outcomes = new Map([
    ['ACCEPTED', totals.accepted.now],
    ['DECLINED', totals.declined.now],
    ['EXPIRED', totals.expired.now],
  ]);
  const perCombo = (keyOf: (combo: RentalCombo) => string) => sumBy(combos, keyOf, (combo) => combo.count);
  const byStatus = perCombo((combo) => combo._id.status);
  const byRefund = perCombo((combo) => rentalRefundState(combo._id));
  return [
    breakdown('vsv_rentals_by_status', fixedSlices(RENTAL_BOOKING_STATUSES, byStatus), { ordered: true, link: RENTALS }),
    breakdown('vsv_rental_refunds', fixedSlices(RENTAL_REFUND_STATES, byRefund), { ordered: true, link: RENTALS }),
    breakdown('vsv_food_by_status', fixedSlices(FOOD_ORDER_STATUSES, countMap(food)), { ordered: true }),
    breakdown('vsv_offer_outcomes', fixedSlices(OFFER_OUTCOMES, outcomes), { ordered: true, link: OFFERS }),
    breakdown('vsv_requests_by_status', fixedSlices(EVENT_REQUEST_STATUSES, countMap(requests)), {
      ordered: true,
      link: REQUESTS,
    }),
    breakdown('vsv_kit_by_status', fixedSlices(VENUE_KIT_INTEREST_STATUSES, countMap(kit)), {
      scope: 'ALL_TIME',
      ordered: true,
      link: KIT,
    }),
  ];
}

/** The ten venues that took the most from food and rented items together. */
function venueLeaderboard(venues: readonly VenueFigures[]): AnalyticsLeaderboard {
  return {
    key: 'vsv_top_venues',
    columns: [
      { key: 'vsv_food_orders', format: 'COUNT' },
      { key: 'vsv_food_sales', format: 'CURRENCY' },
      { key: 'vsv_food_rating', format: 'RATING' },
      { key: 'vsv_rentals', format: 'COUNT' },
      { key: 'vsv_rental_income', format: 'CURRENCY' },
    ],
    rows: venues.map((venue) => ({
      id: venue.id,
      name: venue.name,
      caption: null,
      link: consoleLink('venues', `/venues/${venue.id}`),
      values: [venue.orders, venue.sales, venue.rating, venue.rentals, venue.income],
    })),
  };
}

export async function venueServicesAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const { from, to } = window;
  const [totals, waiting, combos, food, requests, kit, venues] = await Promise.all([
    loadTotals(window),
    refundsWaiting(),
    rentalCombos(from, to),
    foodStatuses(from, to),
    requestStatuses(from, to),
    kitStatuses(),
    topVenues(from, to),
  ]);
  return linkEverything(
    {
      kpis: serviceKpis(totals, waiting),
      trends: serviceTrends(totals, window),
      breakdowns: serviceBreakdowns({ totals, combos, food, requests, kit }),
      leaderboard: venueLeaderboard(venues),
    },
    PAGE
  );
}
