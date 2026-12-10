/**
 * The pod's own side of a venue negotiation: while the venue chat is open the
 * host may still change the ticket price and the fewest paid guests the pod
 * runs with, and every host move — a counter-back or accepting the venue's
 * counter — is held to the same money rules as Create Pod before it lands:
 *
 *   - a full pod covers the venue's price and pays the host something
 *     (breakdownService.assertViablePodEconomics), and
 *   - the host takes something home even at the minimum
 *     (HOST_PAYOUT_NOT_POSITIVE).
 *
 * The ticket and minimum are pod fields, written only while the pod still
 * waits on the venue (no tickets can have sold), and only after the move they
 * came with has landed.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { PodModel, isFreePod } from '@modules/pods/pod/pod.model';
import { POD_AMOUNT_MAX } from '@modules/pods/pod/pod.validation';
import { breakdownService } from '@modules/finance/finance/breakdown.service';
import { hoursBetween, venueMinimumFor } from '@modules/finance/finance/bookingMinimum';
import { discountedQuote } from '@modules/engagement/commissionOffer/commissionOffer.rules';
import {
  assertHostEarnsAtMinimum,
  bookingPayout,
  cleanMinPaidGuests,
  payoutInputsOf,
  type BookingPayout,
  type PayoutPod,
  type PayoutSlot,
} from './venueOffer.payout';
import { isFreeArrangement, type VenueOfferParty, type VenueOfferProposal } from './venueOffer.types';

/** What a host may change about the pod beside a move. Either left out = unchanged. */
export interface PodTermsInput {
  ticket_price?: number | null;
  min_paid_guests?: number | null;
}

export type TermsPod = PayoutPod & {
  _id: unknown;
  pod_type?: string | null;
  pod_amount?: number | null;
  min_paid_guests?: number | null;
};

const POD_FIELDS = 'pod_hosts_id venue_id no_of_spots pod_type pod_amount min_paid_guests commission_offers';

/** The pod a negotiation is for, with the fields its money terms read. */
export async function loadTermsPod(podId: string): Promise<TermsPod> {
  const pod = Types.ObjectId.isValid(podId) ? await PodModel.findById(podId).select(POD_FIELDS).lean() : null;
  if (!pod) throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });
  return pod;
}

/** The pod's terms once the host's changes are laid over what is stored. */
export interface PodTermsAfter {
  ticket: number;
  minPaid: number | null;
  /** Only what changed, ready to $set. */
  set: { pod_amount?: number; min_paid_guests?: number | null };
}

/** A paid pod's ticket as sent: a whole number of rupees from 1 up to the platform's cap. */
function cleanTicket(raw: unknown): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > POD_AMOUNT_MAX) {
    throw new GraphQLError(`Enter a ticket price from 1 to ${POD_AMOUNT_MAX}`, {
      extensions: { code: 'BAD_USER_INPUT', field: 'ticket_price' },
    });
  }
  return value;
}

/** The host's changes over the stored pod, checked. A free pod's ticket stays 0. */
export function podTermsAfter(pod: TermsPod, input: PodTermsInput | null | undefined): PodTermsAfter {
  const set: PodTermsAfter['set'] = {};
  let ticket = Math.max(0, Number(pod.pod_amount) || 0);
  if (input?.ticket_price !== undefined && input.ticket_price !== null) {
    if (isFreePod(pod)) {
      throw new GraphQLError('This pod is free — its ticket stays free', {
        extensions: { code: 'BAD_USER_INPUT', field: 'ticket_price' },
      });
    }
    ticket = cleanTicket(input.ticket_price);
    if (ticket !== pod.pod_amount) set.pod_amount = ticket;
  }
  let minPaid = pod.min_paid_guests ?? null;
  if (input?.min_paid_guests !== undefined && input.min_paid_guests !== null) {
    minPaid = cleanMinPaidGuests(input.min_paid_guests, Number(pod.no_of_spots) || 0);
    if (minPaid !== pod.min_paid_guests) set.min_paid_guests = minPaid;
  }
  return { ticket, minPaid, set };
}

/**
 * The terms about to be agreed (or proposed) hold for the host: a full pod
 * covers the venue and pays them, and they earn at the minimum. `minBusiness`
 * also holds the full pod to the venue's minimum business — for the host's own
 * terms, never for the venue's. Returns the payout, or null for a free booking.
 */
export async function holdHostTerms(
  pod: TermsPod,
  slot: PayoutSlot,
  terms: VenueOfferProposal,
  after: PodTermsAfter,
  opts: { minBusiness: boolean }
): Promise<BookingPayout | null> {
  if (isFreePod(pod) || isFreeArrangement({ model: terms.model }) || after.ticket <= 0) return null;
  const inputs = payoutInputsOf(pod, slot, terms);
  const spots = inputs.booking.spots;
  await breakdownService.assertViablePodEconomics({
    hostUserId: inputs.booking.hostUserId,
    podAmount: after.ticket,
    noOfSpots: spots,
    venueId: inputs.booking.venueId,
    discount: inputs.booking.discount,
    venueAmount: discountedQuote(terms.quote, inputs.booking.discount.VENUE_COMMISSION).total,
    minBusiness: opts.minBusiness
      ? await venueMinimumFor(inputs.booking.venueId, { model: terms.model, guests: spots, hours: hoursBetween(slot.start_at, slot.end_at) })
      : 0,
  });
  const payout = await bookingPayout(inputs.terms, inputs.booking, { ticket_price: after.ticket, min_paid_guests: after.minPaid ?? 0 });
  assertHostEarnsAtMinimum(payout, after.ticket);
  return payout;
}

/** Writes the host's changed terms — only while the pod still waits on the venue, so no ticket has sold. */
export async function savePodTerms(podId: string, set: PodTermsAfter['set']): Promise<void> {
  if (Object.keys(set).length === 0) return;
  const written = await PodModel.updateOne({ _id: new Types.ObjectId(podId), venue_approval_status: 'PENDING' }, { $set: set });
  if (written.matchedCount !== 1) {
    throw new GraphQLError('The ticket price and guests can only change before the pod is live', {
      extensions: { code: 'BAD_REQUEST', reason: 'POD_TERMS_LOCKED' },
    });
  }
}

/** One side's payout, as the quote queries return it. */
export interface PayoutView {
  side: VenueOfferParty;
  min: { paid_guests: number; amount: number };
  max: { paid_guests: number; amount: number };
}

/** The caller's own side of a payout; the other side's never leaves the server. */
export const payoutView = (payout: BookingPayout, side: VenueOfferParty): PayoutView => ({
  side,
  min: side === 'HOST' ? payout.host.min : payout.venue.min,
  max: side === 'HOST' ? payout.host.max : payout.venue.max,
});

/** Both sides' payout on these terms, never held to anything — what a preview shows. Null for a free booking. */
export async function previewPayout(
  pod: TermsPod,
  slot: PayoutSlot,
  terms: VenueOfferProposal,
  after: PodTermsAfter
): Promise<BookingPayout | null> {
  if (isFreePod(pod) || isFreeArrangement({ model: terms.model })) return null;
  const inputs = payoutInputsOf(pod, slot, terms);
  return bookingPayout(inputs.terms, inputs.booking, { ticket_price: after.ticket, min_paid_guests: after.minPaid ?? 0 });
}
