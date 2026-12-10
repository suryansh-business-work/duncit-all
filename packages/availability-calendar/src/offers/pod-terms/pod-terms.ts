import { z } from 'zod';
import type { VenueOfferPodTermsInput } from '@duncit/gql-types';
import {
  POD_TICKET_PRICE_MAX,
  makePodTermsShape,
  minPaidGuestsOk,
  podTermsDefaults as sharedDefaults,
  podTermsInputOf as sharedInputOf,
  type PodTermsValues,
} from '@duncit/forms/schemas';
import type { Translate } from '../../pricing/types';

/**
 * The pod's own terms a host names beside a venue booking. The rules are the
 * shared ones of `@duncit/forms/schemas` (one rule for mWeb, Partners and the
 * native app); this file only binds them to an offer, whose `pax` is the
 * pod's spots and which asks nothing when there is no ticket to change.
 */
export { POD_TICKET_PRICE_MAX, minPaidGuestsOk, type PodTermsValues };

/** The pod a host's answer may change beside a move: its ticket, its minimum paid guests and its spots (`pax`). */
export interface PodTermsSource {
  ticket_price?: number | null;
  min_paid_guests?: number | null;
  /** The pod's spots: the host's own seat is one of them and never pays. */
  pax: number;
}

/**
 * The two pod-term fields for embedding in a larger form. A null source (the
 * venue answering, or a free pod) asks neither: anything passes.
 */
export function podTermsFields(t: Translate, source: PodTermsSource | null) {
  if (!source) return { ticket_price: z.string(), min_paid_guests: z.string() };
  return makePodTermsShape(t, source.pax);
}

/** The two fields as their own schema: what a live preview checks before it asks the server. */
export const makePodTermsSchema = (t: Translate, source: PodTermsSource | null) => z.object(podTermsFields(t, source));

/** Where the two fields start: the pod's own ticket and minimum. */
export const podTermsDefaults = (source: PodTermsSource | null): PodTermsValues => sharedDefaults(source);

/** What the answer sends (`pod_terms`): only what the host changed, or null when they changed nothing (or nothing is asked). */
export function podTermsInputOf(source: PodTermsSource | null, values: Readonly<PodTermsValues>): VenueOfferPodTermsInput | null {
  return source ? sharedInputOf(source, values) : null;
}

/** A paid pod's terms as its offer carries them, or null when there is no ticket to change (a free pod, an older server). */
export const podTermsSourceOf = (offer: Readonly<PodTermsSource>): PodTermsSource | null =>
  offer.ticket_price ? { ticket_price: offer.ticket_price, min_paid_guests: offer.min_paid_guests ?? null, pax: offer.pax } : null;
