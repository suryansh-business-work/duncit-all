import { gql } from '@/generated/graphql';

/**
 * A host's offer to a venue — Create Pod's calendar and live price, and the
 * bargaining over it on the pending screen and in the venue chat. The same
 * operations mWeb sends (`@duncit/utils` VENUE_OFFER_*_SDL, rule 29), written
 * out in full because the mobile codegen reads these templates statically.
 */

/** Which days and hours the venue is open and free (at most 62 days a call). */
export const VenueOfferCalendarDocument = gql(`
  query MobileVenueOfferCalendar(
    $venue_id: ID!
    $from: String!
    $to: String!
    $space_label: String
  ) {
    venueOfferCalendar(venue_id: $venue_id, from: $from, to: $to, space_label: $space_label) {
      buffer_minutes
      min_notice_minutes
      days {
        date
        closed_reason
        open
        close
        busy {
          start
          end
        }
        slots {
          start
          end
          price
          available
        }
      }
    }
  }
`);

/**
 * The server's price of one side's terms, line by line — every offer surface
 * reads this one selection (the price card, the counter preview, the inbox), so
 * every quote shares one type. `gst_inclusive` / `commission_inclusive` say
 * whether the GST and Duncit's commission sit inside the quoted price (frozen
 * on the quote) or are added on top — `venueQuoteLines` lists them either way.
 */
export const VenueQuoteFieldsFragment = gql(`
  fragment MobileVenueQuoteFields on VenuePriceBreakdown {
    model
    rate
    pax
    hours
    base
    rules {
      type
      label
      amount
    }
    cleaning_fee
    pet_fee
    quoted_price
    gst_inclusive
    commission_inclusive
    gst_pct
    taxes
    platform_fee_pct
    platform_fee
    venue_payout
    total
    deposit
  }
`);

/**
 * A window-and-terms price as every offer surface draws it (VenueQuoteCard):
 * Create Pod, Pod Requests, an Auto Pod's venue accept and a venue taking over
 * a pod — one selection, so the four answers share one type.
 */
export const OfferQuoteResultFragment = gql(`
  fragment MobileOfferQuoteResult on VenueOfferQuoteResult {
    ok
    message
    quote {
      ...MobileVenueQuoteFields
    }
  }
`);

/**
 * The server's price for the host's offer at the pod's spots (`quote`) and at
 * the venue's minimum guests (`quote_min`) — or why it cannot be sent.
 * `host_user_id` is the host sending it, whose own pricing switches win over
 * the venue's; left out, the venue's switches then Finance's default price it.
 */
export const VenueOfferQuoteDocument = gql(`
  query MobileVenueOfferQuote($venue_id: ID!, $offer: VenueOfferInput!, $host_user_id: ID) {
    venueOfferQuote(venue_id: $venue_id, offer: $offer, host_user_id: $host_user_id) {
      ...MobileOfferQuoteResult
      quote_min {
        ...MobileVenueQuoteFields
      }
    }
  }
`);

/**
 * The reader's OWN net payout (`VenueOfferPayout`): the least they take home
 * when the pod just goes ahead, and the most with every seat sold. The server
 * never returns the other side's (`OFFER_PAYOUT_FIELDS`).
 */
export const OfferPayoutFieldsFragment = gql(`
  fragment MobileOfferPayoutFields on VenueOfferPayout {
    side
    min {
      paid_guests
      amount
    }
    max {
      paid_guests
      amount
    }
  }
`);

/**
 * Create Pod's payout for the host's offer with the ticket price and minimum
 * paid guests typed so far (`pod_terms`) — only the payout, so the ticket
 * price never re-prices the venue's quote (`VenueOfferQuoteDocument`).
 */
export const VenueOfferPayoutDocument = gql(`
  query MobileVenueOfferPayout(
    $venue_id: ID!
    $offer: VenueOfferInput!
    $host_user_id: ID
    $pod_terms: VenueOfferPodTermsInput
  ) {
    venueOfferQuote(
      venue_id: $venue_id
      offer: $offer
      host_user_id: $host_user_id
      pod_terms: $pod_terms
    ) {
      ok
      message
      payout {
        ...MobileOfferPayoutFields
      }
    }
  }
`);

/**
 * A booking's agreement as the reader's side reads it — only the fields the
 * "Terms agreed" card draws (`VENUE_AGREEMENT_FIELDS`), with only their own
 * payout.
 */
export const VenueAgreementFieldsFragment = gql(`
  fragment MobileVenueAgreementFields on VenueAgreementView {
    agreement_no
    auto_accepted
    venue_total
    ticket_price
    min_paid_guests
    confirm_at_paid_guests
    max_paid_guests
    booking_cutoff_at
    payout_min
    payout_max
    outcome
    pdf_url
  }
`);

/** A counter priced before it is sent, at the most and the fewest guests — either side's — with the reader's own payout. */
export const CounterQuoteResultFragment = gql(`
  fragment MobileCounterQuoteResult on VenueOfferQuoteResult {
    ok
    message
    quote {
      ...MobileVenueQuoteFields
    }
    quote_min {
      ...MobileVenueQuoteFields
    }
    payout {
      ...MobileOfferPayoutFields
    }
  }
`);

/**
 * A booking offer's terms as both sides read them (`POD_VENUE_OFFER_SDL`): the
 * host's terms with what they ask beside the price, the server's quote at both
 * ends of the guests, the round, whose move it is and until when, the
 * venue's counter while there is one, any photos either side attached, how
 * many counters each side has used of its share, and whether it is a free
 * arrangement (a free pod, or a FREE venue with the host's reason) — accepted
 * or declined, never countered.
 */
export const VenueOfferTermsFragment = gql(`
  fragment MobileVenueOfferTerms on VenueBookingOffer {
    slot_id
    venue_id
    pod_id
    start_at
    end_at
    space_label
    model
    rate
    pax
    min_guests
    offerings
    note
    images
    pets
    status
    round
    awaiting
    expires_at
    counters_per_side
    host_counters_used
    venue_counters_used
    free_pod
    free_justification {
      reason
      details
      accepted_at
    }
    quote {
      ...MobileVenueQuoteFields
    }
    quote_min {
      ...MobileVenueQuoteFields
    }
    counter {
      model
      rate
      min_guests
      offerings
      note
      images
      at
      quote {
        ...MobileVenueQuoteFields
      }
      quote_min {
        ...MobileVenueQuoteFields
      }
    }
  }
`);

/**
 * A pod's live offer to its venue — the host's pending screen and the venue
 * chat — with the pod's own ticket price and minimum paid guests (what the
 * host's answers start from) and, once both sides agreed, the agreement as the
 * reader's side reads it.
 */
export const PodVenueOfferDocument = gql(`
  query MobilePodVenueOffer($pod_id: ID!) {
    podVenueOffer(pod_id: $pod_id) {
      ...MobileVenueOfferTerms
      ticket_price
      min_paid_guests
      agreement {
        ...MobileVenueAgreementFields
      }
    }
  }
`);

/**
 * The host takes the venue's counter for the round they read: the booking is
 * confirmed. `pod_terms` carries any ticket price or minimum paid guests they
 * changed beside it (left out: the pod's own).
 */
export const AcceptVenueCounterOfferDocument = gql(`
  mutation MobileAcceptVenueCounterOffer(
    $pod_id: ID!
    $round: Int
    $pod_terms: VenueOfferPodTermsInput
  ) {
    acceptVenueCounterOffer(pod_id: $pod_id, round: $round, pod_terms: $pod_terms) {
      slot_id
      status
    }
  }
`);

/**
 * Whether the host can accept the venue's counter with these pod terms, and
 * what it pays them at the minimum paid guests and with every seat sold —
 * asked before the accept is confirmed, so a loss is refused with its reason
 * first (`HOST_ACCEPT_QUOTE_SDL`).
 */
export const HostAcceptQuoteDocument = gql(`
  query MobileHostAcceptQuote($pod_id: ID!, $pod_terms: VenueOfferPodTermsInput) {
    hostAcceptQuote(pod_id: $pod_id, pod_terms: $pod_terms) {
      ok
      message
      reason
      payout {
        ...MobileOfferPayoutFields
      }
    }
  }
`);

/** The host turns the venue's counter down for the round they read: the hold is released. */
export const RejectVenueCounterOfferDocument = gql(`
  mutation MobileRejectVenueCounterOffer($pod_id: ID!, $reason: String, $round: Int) {
    rejectVenueCounterOffer(pod_id: $pod_id, reason: $reason, round: $round)
  }
`);

/** The host answers the venue's counter with terms of their own; the venue answers next. */
export const CounterVenueOfferAsHostDocument = gql(`
  mutation MobileCounterVenueOfferAsHost(
    $pod_id: ID!
    $terms: VenueOfferTermsInput!
    $note: String
    $round: Int
    $pod_terms: VenueOfferPodTermsInput
  ) {
    counterVenueOfferAsHost(
      pod_id: $pod_id
      terms: $terms
      note: $note
      round: $round
      pod_terms: $pod_terms
    ) {
      slot_id
      status
      round
    }
  }
`);

/** The host's counter-back priced for the pod's own window before it is sent, with any pod terms they changed beside it. */
export const HostCounterQuoteDocument = gql(`
  query MobileHostCounterQuote(
    $pod_id: ID!
    $terms: VenueOfferTermsInput!
    $pod_terms: VenueOfferPodTermsInput
  ) {
    hostCounterQuote(pod_id: $pod_id, terms: $terms, pod_terms: $pod_terms) {
      ...MobileCounterQuoteResult
    }
  }
`);

/** Either side's edit of its own latest counter, priced before it is saved. */
export const EditCounterQuoteDocument = gql(`
  query MobileEditCounterQuote($pod_id: ID!, $terms: VenueOfferTermsInput!) {
    editCounterQuote(pod_id: $pod_id, terms: $terms) {
      ...MobileCounterQuoteResult
    }
  }
`);

/**
 * Either side changes its own latest counter for the round it read, before the
 * other side has seen it (else OFFER_SEEN); the round moves on.
 */
export const EditVenueOfferCounterDocument = gql(`
  mutation MobileEditVenueOfferCounter(
    $pod_id: ID!
    $terms: VenueOfferTermsInput!
    $note: String
    $round: Int!
  ) {
    editVenueOfferCounter(pod_id: $pod_id, terms: $terms, note: $note, round: $round) {
      slot_id
      status
      round
    }
  }
`);

/** Either side takes back its own latest counter before the other side has seen it: the terms before it stand again. */
export const WithdrawVenueOfferCounterDocument = gql(`
  mutation MobileWithdrawVenueOfferCounter($pod_id: ID!, $round: Int!) {
    withdrawVenueOfferCounter(pod_id: $pod_id, round: $round) {
      slot_id
      status
      round
    }
  }
`);
