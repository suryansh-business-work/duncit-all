/**
 * A venue booking's money once it is agreed, as one side reads it — shared by
 * mWeb, the Partners console and the native apps so every screen says the same
 * thing in the same words (rules 27 + 56). Framework-free.
 *
 * - The payout is PRIVATE: the server only ever returns the reader's own side
 *   (`VenueOfferPayout`, `VenueAgreementView`), the least they take home when
 *   the pod just goes ahead and the most with every seat sold.
 * - The minimum paid guests never count the host's own seat: a pod with N spots
 *   has N − 1 seats that pay.
 */

/** One point of a payout: at this many paid guests, this many rupees. */
export interface OfferPayoutPoint {
  paid_guests: number;
  amount: number;
}

/** One side's own payout (`VenueOfferPayout`). */
export interface OfferPayout {
  side: 'HOST' | 'VENUE';
  min: OfferPayoutPoint;
  max: OfferPayoutPoint;
}

/** The agreement as one side reads it (`VenueAgreementView`). */
export interface VenueAgreementView {
  agreement_no: string;
  agreed_at: string;
  auto_accepted: boolean;
  side: 'HOST' | 'VENUE';
  model: string;
  rate: number;
  venue_min_guests: number;
  venue_total: number;
  ticket_price: number;
  min_paid_guests: number | null;
  confirm_at_paid_guests: number;
  max_paid_guests: number;
  booking_cutoff_at: string | null;
  payout_min: number;
  payout_max: number;
  /** CONFIRMED or CANCELLED once the cutoff is checked; null before. */
  outcome: string | null;
  pdf_url: string;
}

/** The fewest and the most paid guests a pod with `spots` places can ask for (the host's seat never pays). */
export function minPaidGuestsBounds(spots: number): { min: number; max: number } {
  const max = Math.max(0, Math.floor(Number(spots) || 0) - 1);
  return { min: max > 0 ? 1 : 0, max };
}

/** A payout as "₹916 – ₹2,136", or one amount when the two ends meet. `money` formats one amount. */
export function payoutRangeText(min: number, max: number, money: (value: number) => string): string {
  return min === max ? money(max) : `${money(min)} – ${money(max)}`;
}

/** The pod terms a host changed beside an answer, or null when they changed nothing (the server keeps the pod's own). */
export function changedPodTerms(
  pod: { ticket_price: number | null | undefined; min_paid_guests: number | null | undefined },
  typed: { ticket_price: number; min_paid_guests: number | null },
): { ticket_price?: number; min_paid_guests?: number } | null {
  const out: { ticket_price?: number; min_paid_guests?: number } = {};
  if (typed.ticket_price !== (pod.ticket_price ?? null)) out.ticket_price = typed.ticket_price;
  if (typed.min_paid_guests !== null && typed.min_paid_guests !== (pod.min_paid_guests ?? null)) out.min_paid_guests = typed.min_paid_guests;
  return Object.keys(out).length > 0 ? out : null;
}

/** The localization key of an agreement's state: waiting for the cutoff, going ahead, or cancelled. */
export function agreementStateKey(agreement: Pick<VenueAgreementView, 'outcome' | 'min_paid_guests'>): string {
  if (agreement.outcome === 'CONFIRMED') return 'availability.agreement.state.confirmed';
  if (agreement.outcome === 'CANCELLED') return 'availability.agreement.state.cancelled';
  return agreement.min_paid_guests ? 'availability.agreement.state.waiting' : 'availability.agreement.state.booked';
}
