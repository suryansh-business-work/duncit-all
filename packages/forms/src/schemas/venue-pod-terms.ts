import { z } from 'zod';
import { changedPodTerms, minPaidGuestsBounds } from '@duncit/utils';

import type { Translate } from './translate';

/**
 * The pod's own terms a host names beside a venue booking: the ticket price and
 * the minimum paid guests the pod goes ahead with (the host's own seat never
 * counts). One rule for Create Pod and for the host's accept / counter in the
 * venue chat, on mWeb, the Partners console and the native app (rules 27 + 56),
 * with the same `availability.agreement.*` copy. The server's twins:
 * `cleanTicket` and `cleanMinPaidGuests` (venueOffer.hostTerms / payout).
 */

/** The most a ticket may cost, in whole rupees: the server's bound (`POD_AMOUNT_MAX`, 1-1999). */
export const POD_TICKET_PRICE_MAX = 1999;

/** The pod's terms an answer starts from (`VenueBookingOffer.ticket_price` / `.min_paid_guests`). */
export interface PodTermsSource {
  ticket_price?: number | null;
  min_paid_guests?: number | null;
}

/** The two fields as a form holds them: typed text, '' for none. */
export interface PodTermsValues {
  ticket_price: string;
  min_paid_guests: string;
}

/** Whether `text` is a whole number from `min` to `max`. */
function wholeIn(text: string, min: number, max: number): boolean {
  const trimmed = text.trim();
  const value = Number(trimmed);
  return trimmed !== '' && Number.isInteger(value) && value >= min && value <= max;
}

/** A usable ticket price: a whole amount from 1 to the server's bound. */
export const ticketPriceOk = (text: string): boolean => wholeIn(text, 1, POD_TICKET_PRICE_MAX);

/**
 * A usable minimum paid guests for a pod with `spots` places: empty (the pod's
 * own, or none), or a whole number from 1 to the spots less the host's seat.
 */
export const minPaidGuestsOk = (text: string, spots: number): boolean => text.trim() === '' || wholeIn(text, 1, minPaidGuestsBounds(spots).max);

/** Both fields usable for a pod with `spots` places: only then is a live payout asked. */
export const podTermsValid = (values: Readonly<PodTermsValues>, spots: number): boolean =>
  ticketPriceOk(values.ticket_price) && minPaidGuestsOk(values.min_paid_guests, spots);

/**
 * The two fields for embedding in an answer's own schema: the ticket price
 * (required: a paid pod already has one) and the minimum paid guests
 * (optional: empty keeps the pod's own). The messages name the bounds.
 */
export function makePodTermsShape(t: Translate, spots: number) {
  const most = minPaidGuestsBounds(spots).max;
  return {
    ticket_price: z.string().refine(ticketPriceOk, t('availability.agreement.ticketPriceInvalid', { vars: { max: POD_TICKET_PRICE_MAX } })),
    min_paid_guests: z
      .string()
      .refine((text) => minPaidGuestsOk(text, spots), t('availability.agreement.minPaidGuestsInvalid', { vars: { max: most } })),
  };
}

/** Where the fields start: the pod's own ticket and minimum. */
export function podTermsDefaults(pod: Readonly<PodTermsSource> | null): PodTermsValues {
  return {
    ticket_price: pod?.ticket_price ? String(pod.ticket_price) : '',
    min_paid_guests: pod?.min_paid_guests ? String(pod.min_paid_guests) : '',
  };
}

/**
 * What an answer sends as `pod_terms`: only what the host changed, or null when
 * they changed nothing (the server then keeps the pod's own). An empty minimum
 * never clears one already set.
 */
export function podTermsInputOf(pod: Readonly<PodTermsSource>, values: Readonly<PodTermsValues>): ReturnType<typeof changedPodTerms> {
  const min = values.min_paid_guests.trim();
  return changedPodTerms(
    { ticket_price: pod.ticket_price, min_paid_guests: pod.min_paid_guests },
    { ticket_price: Number(values.ticket_price.trim()), min_paid_guests: min ? Number(min) : null }
  );
}
