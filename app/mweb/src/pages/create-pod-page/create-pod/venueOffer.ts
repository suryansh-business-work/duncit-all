import { gql, type TypedDocumentNode } from '@apollo/client';
import type { QueryVenueOfferCalendarArgs, QueryVenueOfferQuoteArgs } from '@duncit/gql-types';
import {
  OFFER_PAYOUT_FIELDS,
  VENUE_OFFER_CALENDAR_SDL,
  VENUE_OFFER_QUOTE_SDL,
  type BookingCalendarDay,
  type OfferPayout,
  type VenueQuote,
} from '@duncit/utils';

/** Which days and times the venue is open and free (≤ 62 days a call). */
export const VENUE_OFFER_CALENDAR: TypedDocumentNode<
  { venueOfferCalendar: { buffer_minutes: number; min_notice_minutes: number; days: BookingCalendarDay[] } },
  QueryVenueOfferCalendarArgs
> = gql(VENUE_OFFER_CALENDAR_SDL);

/** The server's price for the host's offer at the most guests (`quote`) and
 * the fewest (`quote_min`) — or why it cannot be sent. `host_user_id` is the
 * host whose venue-offer pricing switches price it (the signed-in host). */
export const VENUE_OFFER_QUOTE: TypedDocumentNode<
  { venueOfferQuote: { ok: boolean; message: string | null; quote: VenueQuote | null; quote_min: VenueQuote | null } },
  QueryVenueOfferQuoteArgs
> = gql(VENUE_OFFER_QUOTE_SDL);

/** The host's own payout for the offer with the ticket price and minimum paid
 * guests typed (`pod_terms`): the least they take home when the pod just goes
 * ahead and the most with every seat sold. Asked apart from the quote, so a
 * ticket price typed never re-prices the venue. Native twin: VenueOfferPayoutDocument. */
export const VENUE_OFFER_PAYOUT: TypedDocumentNode<
  { venueOfferQuote: { ok: boolean; message: string | null; payout: OfferPayout | null } },
  QueryVenueOfferQuoteArgs
> = gql(`
  query VenueOfferPayout($venue_id: ID!, $offer: VenueOfferInput!, $host_user_id: ID, $pod_terms: VenueOfferPodTermsInput) {
    venueOfferQuote(venue_id: $venue_id, offer: $offer, host_user_id: $host_user_id, pod_terms: $pod_terms) {
      ok
      message${OFFER_PAYOUT_FIELDS}
    }
  }
`);
