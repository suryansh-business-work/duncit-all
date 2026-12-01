import type { Types } from 'mongoose';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { RentalBookingModel, type RentalBookingStatus } from '@modules/venues/venueRental/rentalBooking.model';
import type { RefundStateBooking } from '@modules/venues/venueRental/rentalRefundState';
import { VenueFoodOrderModel } from '@modules/venues/venueFood/venueFoodOrder.model';
import { FOOD_PAID_STATUSES, rupees } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { VenueSubscriberModel } from '@modules/venues/venueFood/venueSubscriber.model';
import { EventRequestModel } from '@modules/venues/eventRequest/eventRequest.model';
import { VenueKitInterestModel } from '@modules/venues/venueKit/venueKit.model';
import { VenueChatMessageModel, type VenueChatOfferEvent } from '@microservices/chat/venue/venueChat.model';
import { inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import { mean } from './shapes';
import { perDay, periodGroup, tallyOf, whenTrue, type CountRow, type PeriodDayKey, type Tally } from './aggregates';

/**
 * Everything the Venue Services analytics page reads: rented items, food
 * orders, booking offers, event requests, Venue Kit interest and the people who
 * subscribed to a venue. Slots and the pods at a venue are on the Venues page.
 */

/** Rupees to the paisa. */
export const money = (value: number) => Math.round(value * 100) / 100;


/* ------------------------------ rented items ------------------------------ */

/** Bookings whose rent stands: the Rented Items dashboard's own rule. */
const RENT_STANDS: readonly RentalBookingStatus[] = ['BOOKED', 'RETURNED', 'DAMAGED'];
const rentSum = whenTrue({ $in: ['$status', [...RENT_STANDS]] }, '$rent_amount');

export interface RentalDay extends CountRow {
  rent: number;
}

export const rentalDays = (window: AnalyticsWindow) =>
  RentalBookingModel.aggregate<RentalDay>(perDay('created_at', window, { value: { $sum: 1 }, rent: rentSum }));

/** The facts a refund state is worked out from, one row per distinct combination. */
export interface RentalCombo {
  _id: RefundStateBooking;
  count: number;
}

const isPositive = (field: string) => ({ $cond: [{ $gt: [field, 0] }, 1, 0] });

/** Amounts are folded to "is there any", which is all a refund state asks of them. */
export const rentalCombos = (from: Date, to: Date) =>
  RentalBookingModel.aggregate<RentalCombo>([
    { $match: { created_at: inRange(from, to) } },
    tallyOf({
      status: '$status',
      refund_status: '$refund_status',
      refund_gateway_status: { $ifNull: ['$refund_gateway_status', ''] },
      deposit_amount: isPositive('$deposit_amount'),
      refund_due: isPositive('$refund_due'),
      gateway_refund_id: { $ne: [{ $ifNull: ['$gateway_refund_id', null] }, null] },
      refund_review_reason: {
        $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$refund_review_reason', ''] } }, 0] }, 'SET', ''],
      },
    }),
  ]);

/** Rented items whose refund Duncit still owes right now. */
export const refundsWaiting = () => RentalBookingModel.countDocuments({ refund_status: 'DUE' });

/* ------------------------------ food orders ------------------------------ */

const PAID_ORDER = { payment_status: { $in: [...FOOD_PAID_STATUSES] } };
/** A cancelled order's total goes back to the guest, so it is not a sale. */
const salesSum = whenTrue({ $eq: ['$payment_status', 'PAID'] }, '$total_paise');

export interface FoodDay {
  _id: PeriodDayKey;
  orders: number;
  sales_paise: number;
  cancelled: number;
  coupon_orders: number;
}

export const foodDays = (window: AnalyticsWindow) =>
  VenueFoodOrderModel.aggregate<FoodDay>([
    { $match: { ...PAID_ORDER, ...inEitherPeriod('created_at', window) } },
    periodGroup('created_at', window, {
      orders: { $sum: 1 },
      sales_paise: salesSum,
      cancelled: whenTrue({ $eq: ['$status', 'CANCELLED'] }),
      coupon_orders: whenTrue({ $gt: ['$coupon_discount_paise', 0] }),
    }),
  ]);

export const foodStatuses = (from: Date, to: Date) =>
  VenueFoodOrderModel.aggregate<Tally>([
    { $match: { ...PAID_ORDER, created_at: inRange(from, to) } },
    tallyOf('$status'),
  ]);

/* ------------------------------ booking offers ------------------------------ */

export interface OfferDay {
  _id: PeriodDayKey;
  made: number;
  accepted: number;
  declined: number;
  expired: number;
}

const COUNTED_EVENTS: readonly VenueChatOfferEvent[] = ['OFFER', 'ACCEPTED', 'DECLINED', 'EXPIRED'];
const eventSum = (event: VenueChatOfferEvent) => whenTrue({ $eq: ['$offer.event', event] });

/**
 * Offers and how they closed, read from the venue chat's offer lines: the
 * booking hold is deleted when an offer is declined or expires, so the thread
 * is the only record that keeps every one.
 */
export const offerDays = (window: AnalyticsWindow) =>
  VenueChatMessageModel.aggregate<OfferDay>([
    {
      $match: {
        type: 'OFFER',
        deleted: { $ne: true },
        'offer.event': { $in: [...COUNTED_EVENTS] },
        ...inEitherPeriod('createdAt', window),
      },
    },
    periodGroup('createdAt', window, {
      made: eventSum('OFFER'),
      accepted: eventSum('ACCEPTED'),
      declined: eventSum('DECLINED'),
      expired: eventSum('EXPIRED'),
    }),
  ]);

/* ------------------------------ requests, kit and subscribers ------------------------------ */

export const requestDays = (window: AnalyticsWindow) =>
  EventRequestModel.aggregate<CountRow>([
    { $match: { target_type: 'VENUE', ...inEitherPeriod('created_at', window) } },
    periodGroup('created_at', window),
  ]);

export const requestStatuses = (from: Date, to: Date) =>
  EventRequestModel.aggregate<Tally>([
    { $match: { target_type: 'VENUE', created_at: inRange(from, to) } },
    tallyOf('$status'),
  ]);

export const kitDays = (window: AnalyticsWindow) =>
  VenueKitInterestModel.aggregate<CountRow>(perDay('created_at', window));

/** Every interested venue by follow-up status, as the Venue Kit page's own tiles count them. */
export const kitStatuses = () => VenueKitInterestModel.aggregate<Tally>([tallyOf('$status')]);

export const subscriberDays = (window: AnalyticsWindow) =>
  VenueSubscriberModel.aggregate<CountRow>(perDay('created_at', window));

/* ------------------------------ venues ------------------------------ */

interface VenueFood {
  _id: Types.ObjectId;
  orders: number;
  sales_paise: number;
  rating_sum: number;
  rating_count: number;
}

/** What each venue's food brought in, with what guests rated it. */
const foodByVenue = (from: Date, to: Date) =>
  VenueFoodOrderModel.aggregate<VenueFood>([
    { $match: { ...PAID_ORDER, created_at: inRange(from, to) } },
    {
      $group: {
        _id: '$venue_id',
        orders: { $sum: 1 },
        sales_paise: salesSum,
        rating_sum: { $sum: { $ifNull: ['$feedback.rating', 0] } },
        rating_count: whenTrue({ $gt: ['$feedback.rating', 0] }),
      },
    },
  ]);

interface VenueRent {
  _id: Types.ObjectId;
  rentals: number;
  rent: number;
}

const rentByVenue = (from: Date, to: Date) =>
  RentalBookingModel.aggregate<VenueRent>([
    { $match: { created_at: inRange(from, to) } },
    { $group: { _id: '$venue_id', rentals: { $sum: 1 }, rent: rentSum } },
  ]);

async function venueNames(ids: readonly Types.ObjectId[]): Promise<Map<string, string>> {
  const venues = await VenueModel.find({ _id: { $in: ids } })
    .select('venue_name')
    .lean<Array<{ _id: Types.ObjectId; venue_name: string }>>();
  return new Map(venues.map((venue) => [venue._id.toHexString(), venue.venue_name]));
}

export interface VenueFigures {
  id: string;
  name: string;
  orders: number;
  sales: number;
  /** Null until a guest rates an order. */
  rating: number | null;
  rentals: number;
  income: number;
}

/** One venue's food and rented items in the period, whichever of the two it sold. */
function figuresOf(venueId: Types.ObjectId, food?: VenueFood, rent?: VenueRent) {
  const sales = rupees(food?.sales_paise ?? 0);
  const income = money(rent?.rent ?? 0);
  const rating = food?.rating_count ? mean(food.rating_sum, food.rating_count) : null;
  return { venueId, taken: sales + income, orders: food?.orders ?? 0, sales, rating, rentals: rent?.rentals ?? 0, income };
}

/** The ten venues that took the most from food and rented items together. */
export async function topVenues(from: Date, to: Date): Promise<VenueFigures[]> {
  const [food, rent] = await Promise.all([foodByVenue(from, to), rentByVenue(from, to)]);
  const foodOf = new Map(food.map((row) => [row._id.toHexString(), row]));
  const rentOf = new Map(rent.map((row) => [row._id.toHexString(), row]));
  const ids = new Map([...food, ...rent].map((row) => [row._id.toHexString(), row._id]));
  const ranked = [...ids]
    .map(([id, venueId]) => ({ id, ...figuresOf(venueId, foodOf.get(id), rentOf.get(id)) }))
    .sort((a, b) => b.taken - a.taken || a.id.localeCompare(b.id))
    .slice(0, 10);
  const names = await venueNames(ranked.map((row) => row.venueId));
  return ranked.map((row) => ({ ...row, name: names.get(row.id) ?? '' }));
}
