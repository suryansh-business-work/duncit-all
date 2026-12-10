import type { z } from 'zod';
import type { VenueOfferPodTermsInput } from '@duncit/gql-types';
import { POD_TICKET_PRICE_MAX, minPaidGuestsOk } from '@duncit/availability-calendar';
import { createPodSendsOffer, isFreeVenueOfferModel, minPaidGuestsBounds } from '@duncit/utils';
import type { Translate } from '../../../i18n/fallback';
import { isFreePodType, type CreatePodFormValues } from './create-pod.types';

type MinPaidGuestsSource = Pick<
  CreatePodFormValues,
  'pod_mode' | 'venue_slot_id' | 'partner_request_id' | 'pod_type' | 'venue_offer_model'
>;

/**
 * Whether the pod names a minimum paid guests: it sends its venue an offer, the
 * offer is priced (not a free venue) and the pod sells tickets (a free pod has
 * no paid guests). The step also hides it for the host's own venue. Native
 * twin: asksMinPaidGuests.
 */
export const asksMinPaidGuests = (values: Readonly<MinPaidGuestsSource>): boolean =>
  createPodSendsOffer(values) && !isFreePodType(values.pod_type) && !isFreeVenueOfferModel(values.venue_offer_model);

/** The pod's spots (minPaidGuestsBounds reads a blank as none). */
const spotsOf = (values: Readonly<CreatePodFormValues>) => Number(values.no_of_spots);

/** The minimum, when one is asked: empty, or 1 up to the spots less the host's own seat (server: cleanMinPaidGuests). */
export function refineMinPaidGuests(values: CreatePodFormValues, ctx: z.RefinementCtx, t: Translate) {
  const spots = spotsOf(values);
  if (!asksMinPaidGuests(values) || minPaidGuestsOk(values.min_paid_guests, spots)) return;
  ctx.addIssue({
    code: 'custom',
    path: ['min_paid_guests'],
    message: t('availability.agreement.minPaidGuestsInvalid', { vars: { max: minPaidGuestsBounds(spots).max } }),
  });
}

/** The minimum as CreatePodInput takes it: only when one is asked and typed (none: the pod runs with any number of guests). */
export function minPaidGuestsInput(values: Readonly<CreatePodFormValues>): { min_paid_guests?: number } {
  const typed = values.min_paid_guests.trim();
  return typed && asksMinPaidGuests(values) ? { min_paid_guests: Number(typed) } : {};
}

/**
 * The pod terms the host's payout is priced with (`venueOfferQuote.pod_terms`):
 * the ticket price typed and the minimum when one is typed — or null while the
 * pod asks none, has no usable price yet, or the minimum is not valid.
 */
export function payoutPodTermsOf(values: Readonly<CreatePodFormValues>): VenueOfferPodTermsInput | null {
  const ticket = Number(values.pod_amount) || 0;
  const typed = values.min_paid_guests.trim();
  const priced = Number.isInteger(ticket) && ticket > 0 && ticket <= POD_TICKET_PRICE_MAX;
  if (!asksMinPaidGuests(values) || !priced || !minPaidGuestsOk(typed, spotsOf(values))) return null;
  return { ticket_price: ticket, ...(typed ? { min_paid_guests: Number(typed) } : {}) };
}
