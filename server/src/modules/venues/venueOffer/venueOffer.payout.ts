/**
 * What each side of a venue booking takes home, at both ends of the pod:
 *
 *   - MIN: the pod confirms at its fewest paid guests (the host's "min paid
 *     guests"; the host's own seat never counts).
 *   - MAX: every spot sold.
 *
 * The host's figure is the finance waterfall's `host_receives` — the same
 * podViability the create guard and settlement read, with the venue priced for
 * the people at the venue at that end (a per-guest booking costs less at its
 * minimum, every other basis the same). The venue's figure is its own quote's
 * `venue_payout` at that end. Each side only ever sees its own.
 *
 * A host is never let into a booking that pays them nothing at the minimum:
 * `assertHostEarnsAtMinimum` refuses it (HOST_PAYOUT_NOT_POSITIVE).
 */
import { GraphQLError } from 'graphql';
import { breakdownService } from '@modules/finance/finance/breakdown.service';
import {
  discountedQuote,
  discountForPod,
  type CommissionDiscount,
  type OfferedPod,
} from '@modules/engagement/commissionOffer/commissionOffer.rules';
import { getAppTimeZone } from '@utils/app-time';
import { priceForGuests } from './venueOffer.quote';
import type { OfferCharges, OfferModel, OfferQuote, VenueOfferProposal } from './venueOffer.types';

/** The terms on the table, as the payout prices them. */
export interface PayoutTerms {
  model: OfferModel;
  rate: number;
  /** The fewest people the venue is paid for (0 = whoever comes). */
  min_guests: number;
  charges: OfferCharges | null;
  /** Priced for the pod's spots. */
  quote: OfferQuote;
}

/** The booking the terms are for. */
export interface PayoutBooking {
  hostUserId: string | null;
  venueId: string;
  window: { start: Date; end: Date };
  pets: boolean;
  /** People the pod holds — its spots, the host's seat included. */
  spots: number;
  /** What the pod's commission offers take off Duncit's lines. */
  discount: Readonly<CommissionDiscount>;
}

/** The pod's own money terms: what a ticket costs and the fewest paid guests it runs with. */
export interface PodMoneyTerms {
  ticket_price: number;
  min_paid_guests: number;
}

export interface PayoutPoint {
  paid_guests: number;
  amount: number;
}

export interface SidePayout {
  min: PayoutPoint;
  max: PayoutPoint;
}

export interface BookingPayout {
  host: SidePayout;
  venue: SidePayout;
}

const round2 = (rupees: number) => Math.round(rupees * 100) / 100;

/** The pod a booking is for, as the payout reads it. */
export type PayoutPod = OfferedPod & { no_of_spots?: number | null };

/** The booking itself: the venue, its window and whether pets come. */
export interface PayoutSlot {
  venue_id: unknown;
  start_at: Date;
  end_at: Date;
  offer?: { pets?: boolean | null } | null;
}

/** The payout's inputs for an existing pod and booking, priced on `terms` (the side on the table). */
export function payoutInputsOf(pod: PayoutPod, slot: PayoutSlot, terms: VenueOfferProposal): { terms: PayoutTerms; booking: PayoutBooking } {
  const lead = pod.pod_hosts_id?.[0];
  return {
    terms: { model: terms.model, rate: terms.rate, min_guests: terms.min_guests || 0, charges: terms.charges ?? null, quote: terms.quote },
    booking: {
      hostUserId: lead ? String(lead) : null,
      venueId: String(slot.venue_id),
      window: { start: slot.start_at, end: slot.end_at },
      pets: !!slot.offer?.pets,
      spots: Math.max(0, Math.floor(Number(pod.no_of_spots) || 0)),
      discount: discountForPod(pod),
    },
  };
}

/** The paid guests a full pod sells: every spot but the host's own. */
export const maxPaidGuests = (spots: number) => Math.max(0, Math.floor(Number(spots) || 0) - 1);

/**
 * The fewest paid guests a pod runs with: the host's own number when it is a
 * whole number within the spots they sell, else one fewer than the people the
 * venue is paid for (its minimum less the host's seat), never below one.
 */
export function effectiveMinPaidGuests(minPaid: number | null | undefined, venueMinGuests: number, spots: number): number {
  const most = Math.max(1, maxPaidGuests(spots));
  const own = Math.floor(Number(minPaid));
  if (Number.isFinite(own) && own >= 1) return Math.min(own, most);
  return Math.min(most, Math.max(1, Math.floor(Number(venueMinGuests) || 0) - 1));
}

/**
 * The minimum a paid pod gets when the host names none: the venue's own
 * minimum less the host's seat (effectiveMinPaidGuests' fallback), so the
 * least payout a host is shown is the one the booking cutoff enforces. Null
 * when the pod sells no paid seat at all.
 */
export function defaultMinPaidGuests(venueMinGuests: number, spots: number): number | null {
  return maxPaidGuests(spots) >= 1 ? effectiveMinPaidGuests(null, venueMinGuests, spots) : null;
}

/**
 * The host's min paid guests as sent, or BAD_USER_INPUT: a whole number from
 * one up to the paid guests the pod sells. Left out (null) by builds from
 * before the field.
 */
export function cleanMinPaidGuests(raw: unknown, spots: number): number | null {
  if (raw === undefined || raw === null) return null;
  const value = Number(raw);
  const most = maxPaidGuests(spots);
  if (!Number.isInteger(value) || value < 1 || value > most) {
    throw new GraphQLError(`Pick between 1 and ${Math.max(1, most)} paid guests for the pod to go ahead`, {
      extensions: { code: 'BAD_USER_INPUT', reason: 'MIN_PAID_GUESTS_RANGE', field: 'min_paid_guests', max: most },
    });
  }
  return value;
}

/**
 * What the venue is paid with `people` at the venue (the host included): a
 * per-guest booking priced again for them — never fewer than its minimum —
 * every other basis its quote, re-split at the pod's reduced commission as it
 * will settle. Pure but for the clock-free price calculation.
 */
export function venueQuoteAt(terms: PayoutTerms, booking: PayoutBooking, people: number): OfferQuote {
  const repriced =
    terms.model === 'PER_GUEST'
      ? priceForGuests(
          { model: 'PER_GUEST', rate: terms.rate, min_guests: terms.min_guests, pets: booking.pets, charges: terms.charges },
          booking.window,
          people,
          terms.quote,
          getAppTimeZone()
        )
      : null;
  const quote = repriced ? { ...terms.quote, ...repriced } : terms.quote;
  return discountedQuote(quote, booking.discount.VENUE_COMMISSION);
}

/** The host's take-home with `paid` guests paying `ticket` each, on the finance waterfall. */
async function hostTakeHome(terms: PayoutTerms, booking: PayoutBooking, ticket: number, paid: number): Promise<number> {
  const verdict = await breakdownService.podViability({
    hostUserId: booking.hostUserId,
    podAmount: ticket,
    noOfSpots: paid + 1,
    venueId: booking.venueId,
    discount: booking.discount,
    venueAmount: venueQuoteAt(terms, booking, paid + 1).total,
  });
  return round2(verdict.waterfall.host_receives);
}

/** Both sides' take-home at the pod's minimum and at a full pod. */
export async function bookingPayout(terms: PayoutTerms, booking: PayoutBooking, pod: PodMoneyTerms): Promise<BookingPayout> {
  const most = maxPaidGuests(booking.spots);
  const fewest = effectiveMinPaidGuests(pod.min_paid_guests, terms.min_guests, booking.spots);
  const ticket = Math.max(0, Number(pod.ticket_price) || 0);
  const [hostMin, hostMax] = await Promise.all([
    hostTakeHome(terms, booking, ticket, fewest),
    hostTakeHome(terms, booking, ticket, most),
  ]);
  const venueAt = (paid: number) => round2(venueQuoteAt(terms, booking, paid + 1).venue_payout);
  return {
    host: { min: { paid_guests: fewest, amount: hostMin }, max: { paid_guests: most, amount: hostMax } },
    venue: { min: { paid_guests: fewest, amount: venueAt(fewest) }, max: { paid_guests: most, amount: venueAt(most) } },
  };
}

/**
 * The host earns something even when the pod only just confirms, or
 * HOST_PAYOUT_NOT_POSITIVE. A free pod sells no tickets and is never held to it.
 */
export function assertHostEarnsAtMinimum(payout: BookingPayout, ticketPrice: number): void {
  if (!(Number(ticketPrice) > 0)) return;
  const { paid_guests, amount } = payout.host.min;
  if (amount > 0) return;
  throw new GraphQLError(
    `At ${paid_guests} paid guests you would take home ₹${amount}. Raise the ticket price or the minimum paid guests, or ask the venue for less.`,
    {
      extensions: {
        code: 'BAD_USER_INPUT',
        reason: 'HOST_PAYOUT_NOT_POSITIVE',
        field: 'min_paid_guests',
        paid_guests,
        payout_min: amount,
      },
    }
  );
}
