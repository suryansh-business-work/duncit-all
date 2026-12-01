/**
 * Analytics > Venue Services against a real database: rented items and their
 * refunds, food orders and coupons, offers read from the venue chat, event
 * requests, Venue Kit interest and subscribers, by period and by venue.
 */
import { Types } from 'mongoose';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { RentalBookingModel } from '@modules/venues/venueRental/rentalBooking.model';
import { VenueFoodOrderModel } from '@modules/venues/venueFood/venueFoodOrder.model';
import { VenueSubscriberModel } from '@modules/venues/venueFood/venueSubscriber.model';
import { EventRequestModel } from '@modules/venues/eventRequest/eventRequest.model';
import { VenueKitInterestModel } from '@modules/venues/venueKit/venueKit.model';
import { VenueChatMessageModel } from '@microservices/chat/venue/venueChat.model';
import { venueServicesAnalytics } from '../../entity/venueServices.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const CAFE = new Types.ObjectId();
const STUDIO = new Types.ObjectId();
const id = () => new Types.ObjectId();

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((item) => item.key === key)?.slices ?? []).map((s) => [s.key, s.value]));
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, seriesKey: string) =>
  page.trends
    .find((item) => item.key === trendKey)
    ?.series.find((item) => item.key === seriesKey)
    ?.values.reduce((sum, value) => sum + value, 0);

interface Rental {
  status: string;
  rent: number;
  at: Date;
  venue?: Types.ObjectId;
  deposit?: number;
  due?: number;
  refund?: string;
  gateway?: string;
  queued?: boolean;
  review?: string;
}

const seedRentals = (rows: Rental[]) =>
  RentalBookingModel.collection.insertMany(
    rows.map((row) => ({
      payment_doc_id: id(),
      item_id: id(),
      venue_id: row.venue ?? CAFE,
      status: row.status,
      rent_amount: row.rent,
      deposit_amount: row.deposit ?? 0,
      refund_due: row.due ?? 0,
      refund_status: row.refund ?? 'NONE',
      ...(row.gateway === undefined ? {} : { refund_gateway_status: row.gateway }),
      ...(row.queued ? { gateway_refund_id: id() } : {}),
      ...(row.review === undefined ? {} : { refund_review_reason: row.review }),
      created_at: row.at,
    }))
  );

interface Food {
  total: number;
  at: Date;
  venue?: Types.ObjectId;
  payment?: string;
  status?: string;
  coupon?: number;
  rating?: number;
}

const seedFood = (rows: Food[]) =>
  VenueFoodOrderModel.collection.insertMany(
    rows.map((row) => ({
      order_no: String(id()),
      client_key: String(id()),
      venue_id: row.venue ?? CAFE,
      total_paise: row.total,
      coupon_discount_paise: row.coupon ?? 0,
      payment_status: row.payment ?? 'PAID',
      status: row.status ?? 'SERVED',
      ...(row.rating ? { feedback: { rating: row.rating, submitted_at: row.at } } : {}),
      created_at: row.at,
    }))
  );

const seedLines = (rows: Array<{ event: string; at: Date; deleted?: boolean; type?: string }>) =>
  VenueChatMessageModel.collection.insertMany(
    rows.map((row) => ({
      pod_id: String(id()),
      venue_id: String(CAFE),
      user_id: String(id()),
      side: 'HOST',
      type: row.type ?? 'OFFER',
      offer: { event: row.event },
      deleted: row.deleted ?? false,
      createdAt: row.at,
    }))
  );

const seedRequests = (rows: Array<{ status: string; at: Date; type?: string }>) =>
  EventRequestModel.collection.insertMany(
    rows.map((row) => ({
      target_type: row.type ?? 'VENUE',
      target_id: CAFE,
      requester_id: id(),
      status: row.status,
      created_at: row.at,
    }))
  );

const seedKit = (rows: Array<{ status: string; at: Date }>) =>
  VenueKitInterestModel.collection.insertMany(
    rows.map((row) => ({ email: `${String(id())}@venue.test`, status: row.status, source: 'WEBSITE', created_at: row.at }))
  );

const seedSubscribers = (days: Date[]) =>
  VenueSubscriberModel.collection.insertMany(
    days.map((at) => ({ venue_id: CAFE, phone: String(id()), is_active: true, created_at: at }))
  );

async function seed() {
  await VenueModel.collection.insertMany([
    { _id: CAFE, venue_name: 'Corner Cafe' },
    { _id: STUDIO, venue_name: 'Clay Studio' },
  ]);
  await seedRentals([
    { status: 'BOOKED', rent: 500.5, deposit: 200, at: ago(1) },
    { status: 'BOOKED', rent: 100, at: ago(2) },
    { status: 'RETURNED', rent: 300, deposit: 100, due: 100, refund: 'PAID', gateway: 'SUCCEEDED', queued: true, at: ago(3), venue: STUDIO },
    { status: 'DAMAGED', rent: 50, due: 20, refund: 'DUE', gateway: 'QUEUED', queued: true, at: ago(4) },
    { status: 'UNAVAILABLE', rent: 900, due: 900, refund: 'DUE', review: 'Over the captured amount', at: ago(5) },
    { status: 'RELEASED', rent: 70, due: 70, refund: 'DUE', gateway: 'FAILED', queued: true, at: ago(6) },
    { status: 'CANCELLED', rent: 80, due: 80, refund: 'IN_PAYMENT', at: ago(7) },
    { status: 'RETURNED', rent: 40, due: 40, refund: 'DUE', at: ago(8) },
    // The previous period, then one older than both.
    { status: 'RETURNED', rent: 250, at: ago(40) },
    { status: 'RETURNED', rent: 999, due: 10, refund: 'DUE', at: ago(70) },
  ]);
  await seedFood([
    { total: 25_050, coupon: 500, rating: 5, at: ago(1) },
    { total: 10_000, rating: 4, at: ago(2), status: 'READY' },
    { total: 40_000, at: ago(3), payment: 'REFUNDED', status: 'CANCELLED' },
    { total: 70_000, at: ago(4), venue: STUDIO, status: 'PLACED' },
    // Never paid: not on any board.
    { total: 99_000, at: ago(2), payment: 'PENDING', status: 'PLACED' },
    { total: 99_000, at: ago(2), payment: 'FAILED', status: 'PLACED' },
    { total: 12_000, at: ago(45) },
    { total: 80_000, at: ago(90) },
  ]);
  await seedLines([
    { event: 'OFFER', at: ago(1) },
    { event: 'OFFER', at: ago(2) },
    { event: 'OFFER', at: ago(3) },
    { event: 'COUNTER', at: ago(3) },
    { event: 'ACCEPTED', at: ago(2) },
    { event: 'DECLINED', at: ago(2) },
    { event: 'EXPIRED', at: ago(1) },
    { event: 'ACCEPTED', at: ago(2), deleted: true },
    { event: 'ACCEPTED', at: ago(2), type: 'TEXT' },
    { event: 'OFFER', at: ago(40) },
    { event: 'ACCEPTED', at: ago(40) },
    { event: 'OFFER', at: ago(80) },
  ]);
  await seedRequests([
    { status: 'OPEN', at: ago(1) },
    { status: 'FULFILLED', at: ago(2) },
    { status: 'FULFILLED', at: ago(3) },
    { status: 'OPEN', at: ago(1), type: 'HOST' },
    { status: 'REJECTED', at: ago(50) },
  ]);
  await seedKit([
    { status: 'NEW', at: ago(1) },
    { status: 'CONVERTED', at: ago(35) },
    { status: 'NOT_INTERESTED', at: ago(200) },
  ]);
  await seedSubscribers([ago(1), ago(2), ago(33), ago(100)]);
}

describe('venueServicesAnalytics', () => {
  it('counts rented items and the rent that stands, with the previous period beside them', async () => {
    await seed();
    const page = await venueServicesAnalytics(window);

    expect(kpi(page, 'vsv_rentals')).toMatchObject({ value: 8, previous: 1, format: 'COUNT' });
    // 500.5 + 100 + 300 + 50 + 40: a sold-out, released or cancelled item earns no rent.
    expect(kpi(page, 'vsv_rental_income')).toMatchObject({ value: 990.5, previous: 250, format: 'CURRENCY' });
    // Every refund still owed, whenever the item was booked.
    expect(kpi(page, 'vsv_refunds_waiting')).toMatchObject({ value: 5, previous: null, higher_is_better: false });
  });

  it('counts paid food orders, what the venue kept, the cancelled share and coupon use', async () => {
    await seed();
    const page = await venueServicesAnalytics(window);

    expect(kpi(page, 'vsv_food_orders')).toMatchObject({ value: 4, previous: 1 });
    expect(kpi(page, 'vsv_food_sales')).toMatchObject({ value: 1050.5, previous: 120, format: 'CURRENCY' });
    expect(kpi(page, 'vsv_food_cancel_rate')).toMatchObject({ value: 25, previous: 0, higher_is_better: false });
    expect(kpi(page, 'vsv_coupon_orders')).toMatchObject({ value: 1, previous: 0 });
  });

  it('reads offers from the venue chat, leaving out counters, withdrawn lines and ordinary messages', async () => {
    await seed();
    const page = await venueServicesAnalytics(window);

    expect(kpi(page, 'vsv_offers_made')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'vsv_offer_accept_rate')).toMatchObject({ value: 33.3, previous: 100, format: 'PERCENT' });
    expect(slices(page, 'vsv_offer_outcomes')).toEqual({ ACCEPTED: 1, DECLINED: 1, EXPIRED: 1 });
  });

  it('counts event requests to venues only, kit interest and subscribers', async () => {
    await seed();
    const page = await venueServicesAnalytics(window);

    expect(kpi(page, 'vsv_event_requests')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'vsv_kit_interests')).toMatchObject({ value: 1, previous: 1 });
    expect(kpi(page, 'vsv_subscribers')).toMatchObject({ value: 2, previous: 1 });
    expect(slices(page, 'vsv_requests_by_status')).toEqual({
      OPEN: 1,
      ACCEPTED: 0,
      COUNTERED: 0,
      REJECTED: 0,
      FULFILLED: 2,
      DISMISSED: 0,
    });
    // The Venue Kit page counts every interested venue, not the period's.
    expect(slices(page, 'vsv_kit_by_status')).toEqual({ NEW: 1, CONTACTED: 0, CONVERTED: 1, NOT_INTERESTED: 1 });
    expect(page.breakdowns.find((item) => item.key === 'vsv_kit_by_status')?.scope).toBe('ALL_TIME');
  });

  it('splits rentals and food by status, and each rental by where its refund stands', async () => {
    await seed();
    const page = await venueServicesAnalytics(window);

    expect(slices(page, 'vsv_rentals_by_status')).toEqual({
      BOOKED: 2,
      UNAVAILABLE: 1,
      CANCELLED: 1,
      RELEASED: 1,
      RETURNED: 2,
      DAMAGED: 1,
    });
    expect(slices(page, 'vsv_rental_refunds')).toEqual({
      NOT_ELIGIBLE: 1,
      AWAITING_RETURN: 1,
      ELIGIBLE: 1,
      PROCESSING: 1,
      REFUNDED: 1,
      FAILED: 1,
      REQUIRES_REVIEW: 1,
      IN_PAYMENT: 1,
    });
    expect(slices(page, 'vsv_food_by_status')).toEqual({
      PLACED: 1,
      ACCEPTED: 0,
      PREPARING: 0,
      READY: 1,
      SERVED: 1,
      CANCELLED: 1,
    });
  });

  it('draws the period’s totals over its buckets', async () => {
    await seed();
    const page = await venueServicesAnalytics(window);

    expect(page.trends.map((item) => [item.key, item.format])).toEqual([
      ['vsv_money', 'CURRENCY'],
      ['vsv_orders', 'COUNT'],
      ['vsv_requests', 'COUNT'],
    ]);
    expect(seriesTotal(page, 'vsv_money', 'vsv_rental_income')).toBe(990.5);
    expect(seriesTotal(page, 'vsv_money', 'vsv_food_sales')).toBe(1050.5);
    expect(seriesTotal(page, 'vsv_orders', 'vsv_rentals')).toBe(8);
    expect(seriesTotal(page, 'vsv_orders', 'vsv_food_orders')).toBe(4);
    expect(seriesTotal(page, 'vsv_orders', 'vsv_subscribers')).toBe(2);
    expect(seriesTotal(page, 'vsv_requests', 'vsv_offers_made')).toBe(3);
    expect(seriesTotal(page, 'vsv_requests', 'vsv_event_requests')).toBe(3);
    expect(seriesTotal(page, 'vsv_requests', 'vsv_kit_interests')).toBe(1);
  });

  it('ranks venues by food and rent together, unrated food showing no rating', async () => {
    await seed();
    const gone = new Types.ObjectId();
    await seedRentals([{ status: 'BOOKED', rent: 10, at: ago(1), venue: gone }]);
    const page = await venueServicesAnalytics(window);

    expect(page.leaderboard?.columns.map((column) => column.key)).toEqual([
      'vsv_food_orders',
      'vsv_food_sales',
      'vsv_food_rating',
      'vsv_rentals',
      'vsv_rental_income',
    ]);
    expect(page.leaderboard?.rows).toMatchObject([
      { id: String(CAFE), name: 'Corner Cafe', values: [3, 350.5, 4.5, 7, 690.5] },
      { id: String(STUDIO), name: 'Clay Studio', values: [1, 700, null, 1, 300] },
      { id: String(gone), name: '', values: [0, 0, null, 1, 10] },
    ]);
    expect(page.leaderboard?.rows[0].link).toEqual({ surface: 'venues', path: `/venues/${String(CAFE)}` });
  });

  it('orders venues that took the same by id', async () => {
    const [first, second] = [id(), id()].sort((a, b) => String(a).localeCompare(String(b)));
    await seedFood([
      { total: 100, at: ago(1), venue: second },
      { total: 100, at: ago(1), venue: first },
    ]);
    const page = await venueServicesAnalytics(window);
    expect(page.leaderboard?.rows.map((row) => row.id)).toEqual([String(first), String(second)]);
  });

  it('links every widget to the page its records are on', async () => {
    await seed();
    const page = await venueServicesAnalytics(window);

    expect(page.link).toEqual({ surface: 'venues', path: '/venues' });
    expect(kpi(page, 'vsv_rentals')?.link).toEqual({ surface: 'finance', path: '/rented-items' });
    expect(kpi(page, 'vsv_food_sales')?.link).toEqual({ surface: 'venues', path: '/venues' });
    expect(kpi(page, 'vsv_offers_made')?.link).toEqual({ surface: 'pods', path: '/pod-monitoring' });
    expect(kpi(page, 'vsv_event_requests')?.link).toEqual({ surface: 'venues', path: '/event-requests' });
    expect(kpi(page, 'vsv_kit_interests')?.link).toEqual({ surface: 'venues', path: '/venue-kit' });
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns];
    expect(widgets.filter((widget) => !widget.link)).toEqual([]);
  });

  it('reads zero everywhere on an empty database', async () => {
    const page = await venueServicesAnalytics(window);

    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.filter((item) => item.value !== 0)).toEqual([]);
    expect(page.breakdowns.flatMap((item) => item.slices).filter((slice) => slice.value !== 0)).toEqual([]);
    expect(page.trends.flatMap((item) => item.series.flatMap((line) => line.values)).filter((value) => value !== 0)).toEqual([]);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
