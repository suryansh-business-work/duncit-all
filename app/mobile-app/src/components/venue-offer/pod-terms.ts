/**
 * The pod's own terms a host names beside a venue booking: the shared rules of
 * `@duncit/forms/schemas` (one rule for mWeb, Partners and the app), under the
 * names this app's call sites use.
 */
export {
  POD_TICKET_PRICE_MAX,
  makePodTermsShape as podTermsShape,
  minPaidGuestsOk,
  podTermsDefaults,
  podTermsInputOf,
  podTermsValid,
  ticketPriceOk,
  type PodTermsSource,
  type PodTermsValues,
} from '@duncit/forms/schemas';
