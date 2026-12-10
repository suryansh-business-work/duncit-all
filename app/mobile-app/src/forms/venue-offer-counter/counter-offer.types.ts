import type { VenueOfferCounterValues } from '@duncit/forms/schemas';

import type { PodTermsValues } from '@/components/venue-offer/pod-terms';

export type CounterOfferValues = VenueOfferCounterValues;

/** The counter sheet's values: the counter, and the pod terms a host may change beside it (unused otherwise). */
export type CounterFormValues = CounterOfferValues & PodTermsValues;

/**
 * The minimum travels only with a per-guest price — left out, the minimum on
 * the table stands. One rule with the web counter (@duncit/forms).
 */
export {
  counterAsksMinGuests as asksMinGuests,
  venueOfferCounterTermsOf as counterTermsOf,
} from '@duncit/forms/schemas';
