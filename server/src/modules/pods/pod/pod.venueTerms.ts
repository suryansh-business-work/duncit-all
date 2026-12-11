/**
 * The host's own terms for a pod booked by an offer to a venue, checked where
 * the pod is made (create and resubmit): the fewest paid guests the pod runs
 * with, and — for a paid pod — that the host still takes something home at
 * that minimum (HOST_PAYOUT_NOT_POSITIVE). The full-pod rules stay with
 * breakdownService.assertViablePodEconomics; this adds the other end.
 *
 * The host's own venue has no other side to agree with, so neither applies.
 */
import type { CommissionDiscount } from '@modules/engagement/commissionOffer/commissionOffer.rules';
import { FREE_OFFER_MODEL } from '@modules/venues/venueOffer/venueOffer.types';
import { isFreePod } from './pod.model';
import { leadHostOf, type ResolvedVenueOffer } from './pod.venue';

export interface VenueTermsInput {
  pod_type?: string | null;
  pod_amount?: number | null;
  no_of_spots?: number | null;
  min_paid_guests?: unknown;
  pod_hosts_id?: unknown[] | null;
}

/**
 * The pod's min paid guests to store (null without an offer and at the host's
 * own venue), after holding the host's payout at that minimum above ₹0. A paid
 * pod whose host names none — older builds never send it — stores the venue's
 * minimum less the host's seat: the same number its least payout is worked out
 * at, so the booking cutoff always checks what the host was shown.
 */
export async function hostTermsForOffer(
  input: VenueTermsInput,
  offer: ResolvedVenueOffer | null,
  venueId: unknown,
  discount: Readonly<CommissionDiscount>
): Promise<number | null> {
  if (!offer || offer.own || !offer.priced || !venueId) return null;
  const { assertHostEarnsAtMinimum, bookingPayout, cleanMinPaidGuests, defaultMinPaidGuests } = await import(
    '@modules/venues/venueOffer/venueOffer.payout'
  );
  const spots = Math.max(0, Math.floor(Number(input.no_of_spots) || 0));
  const named = cleanMinPaidGuests(input.min_paid_guests, spots);
  const ticket = Math.max(0, Number(input.pod_amount) || 0);
  if (isFreePod({ pod_type: input.pod_type }) || offer.request.model === FREE_OFFER_MODEL || ticket <= 0) return named;
  const minPaid = named ?? defaultMinPaidGuests(offer.priced.min_guests, spots);
  const payout = await bookingPayout(
    {
      model: offer.request.model,
      rate: Number(offer.request.rate),
      min_guests: offer.priced.min_guests,
      charges: offer.priced.charges,
      quote: offer.quote,
    },
    {
      hostUserId: leadHostOf(input.pod_hosts_id),
      venueId: String(venueId),
      window: { start: offer.priced.start, end: offer.priced.end },
      pets: !!offer.request.pets,
      spots,
      discount,
    },
    { ticket_price: ticket, min_paid_guests: minPaid ?? 0 }
  );
  assertHostEarnsAtMinimum(payout, ticket);
  return minPaid;
}
