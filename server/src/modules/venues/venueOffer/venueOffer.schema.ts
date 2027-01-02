export const venueOfferTypeDefs = /* GraphQL */ `
  "How the host offers to pay the venue."
  enum VenueOfferModel {
    "rate x guests (a minimum order value per person)"
    PER_GUEST
    "rate x hours booked"
    PER_HOUR
    "one price for the picked window"
    FLAT
    "the venue gives the window for nothing (a host's opening offer only, with a FreeJustificationInput; accepted or declined, never countered)"
    FREE
  }

  "Why a host made a pod or a venue booking free. Duncit allows free only for these."
  enum FreeArrangementReason {
    INITIATIVE
    PROMOTIONAL
    CAMPAIGN
    "details required"
    OTHER
  }

  "The host's justification for a free pod or a free venue. accepted must be true: the host accepts Duncit's free policy."
  input FreeJustificationInput {
    reason: FreeArrangementReason!
    "Required for OTHER (3-300 characters); optional otherwise."
    details: String
    accepted: Boolean!
  }

  "Why a pod or a venue booking is free, as the host gave it."
  type FreeJustification {
    reason: FreeArrangementReason!
    details: String!
    "When the host accepted Duncit's free policy (ISO)."
    accepted_at: String
  }

  "SENT: the host's terms, the venue answers. COUNTERED: the venue's terms, the host answers. ACCEPTED / DECLINED: closed."
  enum VenueOfferStatus {
    SENT
    COUNTERED
    ACCEPTED
    DECLINED
  }

  enum VenueOfferParty {
    HOST
    VENUE
  }

  enum VenueOfferAction {
    OFFER
    COUNTER
    ACCEPT
    REJECT
  }

  "A host's venue booking: the window, the guests and the terms. The server prices it; a client never sends a total."
  input VenueOfferInput {
    start_at: String!
    end_at: String!
    space_label: String
    "Guests; on Create Pod this is always the pod's spots (the most guests)."
    pax: Int
    pets: Boolean
    model: VenueOfferModel!
    "Rupees per guest, per hour, or the flat price."
    rate: Float!
    "What the venue should provide for this money, one point each (Create Pod requires at least one)."
    offerings: [String!]
    "Anything else asked of the venue. Optional."
    note: String
    "Required with model FREE: why the venue is asked to give the window for nothing."
    free_justification: FreeJustificationInput
  }

  "Price terms one side puts forward. A counter may also change the fewest guests and the points (left out: unchanged)."
  input VenueOfferTermsInput {
    model: VenueOfferModel!
    rate: Float!
    "The fewest guests the venue is paid for (1 up to the booking's guests)."
    min_guests: Int
    "What the venue provides for this money, one point each."
    offerings: [String!]
    "Photos uploaded from the mover's device (at most 4; never stock images or videos). Left out: none."
    images: [String!]
  }

  type VenueOfferCounter {
    model: VenueOfferModel!
    rate: Float!
    "The fewest guests the venue is paid for on these terms."
    min_guests: Int!
    offerings: [String!]!
    "Photos the venue attached to its counter."
    images: [String!]!
    "Priced for the most guests."
    quote: VenuePriceBreakdown!
    "Priced for the fewest guests."
    quote_min: VenuePriceBreakdown!
    note: String!
    at: String
  }

  type VenueOfferHistoryEntry {
    by: VenueOfferParty!
    action: VenueOfferAction!
    model: VenueOfferModel
    rate: Float
    total: Float
    min_guests: Int
    note: String!
    at: String
  }

  "A venue booking negotiated by offer, as the venue's inbox, the chat and the host's pod show it."
  type VenueBookingOffer {
    slot_id: ID!
    venue_id: ID!
    pod_id: ID
    start_at: String!
    end_at: String!
    space_label: String!
    "The host's terms (their offer, or their latest counter)."
    model: VenueOfferModel!
    rate: Float!
    "The most guests: the pod's spots."
    pax: Int!
    "The fewest guests the venue is paid for on the host's terms."
    min_guests: Int!
    "What the host asks the venue to provide."
    offerings: [String!]!
    "The host's note to the venue."
    note: String!
    "Photos the host attached to their latest counter-back."
    images: [String!]!
    pets: Boolean!
    "The host's terms, priced for the most guests with the venue's charges and Duncit's commission on top."
    quote: VenuePriceBreakdown!
    "The host's terms priced for the fewest guests."
    quote_min: VenuePriceBreakdown!
    status: VenueOfferStatus!
    "The version of the terms on the table: 1 for the host's offer, moving on with every counter, edit or withdrawal. Answers name the round they read."
    round: Int!
    "The venue's counter, while it is the terms on the table."
    counter: VenueOfferCounter
    history: [VenueOfferHistoryEntry!]!
    "Whose move it is; null once closed."
    awaiting: VenueOfferParty
    "When the side whose move it is must answer by (ISO); null once closed or on offers made before expiry."
    expires_at: String
    "Counter offers each side may make on this booking (Pod Settings: half the total)."
    counters_per_side: Int!
    "Counters the host has made so far (the opening offer is not one)."
    host_counters_used: Int!
    "Counters the venue has made so far."
    venue_counters_used: Int!
    "The pod was free when the offer was made: the venue accepts or declines it, nobody counters (counters_per_side is 0)."
    free_pod: Boolean!
    "Why a FREE offer is free; null on a priced offer."
    free_justification: FreeJustification
    "The pod's ticket price, which the host may still change while the offer is open."
    ticket_price: Int
    "The fewest paid guests the pod runs with (the host's seat never counts); null when the host set none."
    min_paid_guests: Int
    "Once both sides agreed: the agreement as the CALLER's side reads it (only their payout). Null before, and for anyone but the pod's hosts and the venue's owner."
    agreement: VenueAgreementView
  }

  "A live price for an offer or a counter, at the most and the fewest guests. ok = false: why it cannot be sent (message)."
  type VenueOfferQuoteResult {
    ok: Boolean!
    message: String
    "Why the terms cannot be sent, when the server names it: BELOW_MIN_SPEND, BELOW_MIN_BUSINESS, BELOW_VENUE_MINIMUM, …"
    reason: String
    quote: VenuePriceBreakdown
    quote_min: VenuePriceBreakdown
    "The caller's OWN net payout on these terms, at the pod's minimum paid guests and with every seat sold. Null when there is nothing to pay out (a free booking, or no ticket price yet). The other side's payout is never returned."
    payout: VenueOfferPayout
  }

  "One end of a payout: how many paid guests (the host's seat never counts) and the take-home in rupees, after GST, fees and commission."
  type VenueOfferPayoutPoint {
    paid_guests: Int!
    amount: Float!
  }

  "One side's own net payout on a booking: when the pod just goes ahead, and when every seat sells."
  type VenueOfferPayout {
    side: VenueOfferParty!
    min: VenueOfferPayoutPoint!
    max: VenueOfferPayoutPoint!
  }

  "What the host may change about the pod beside a move in the venue chat, while the pod is not yet live. Either left out = unchanged."
  input VenueOfferPodTermsInput {
    "The ticket price in whole rupees (1-1999). Not for a free pod."
    ticket_price: Int
    "The fewest paid guests the pod runs with (1 up to the spots less the host's own). Checked at the booking cutoff: fewer, and the pod is cancelled with a full refund to every guest."
    min_paid_guests: Int
  }

  "Whether the host can accept the venue's counter, and what it pays them."
  type VenueOfferAcceptQuote {
    ok: Boolean!
    message: String
    "Why it cannot be accepted, when the server names it: HOST_PAYOUT_NOT_POSITIVE, VENUE_NOT_COVERED, NO_EARNINGS, …"
    reason: String
    payout: VenueOfferPayout
  }

  "A booking's agreement (the contract both sides were sent), as ONE side reads it: only that side's payout."
  type VenueAgreementView {
    agreement_no: String!
    agreed_at: String!
    "The reader's side: HOST or VENUE."
    side: VenueOfferParty!
    "The venue's auto-accept took it; nobody pressed accept."
    auto_accepted: Boolean!
    model: String!
    rate: Float!
    "The fewest people the venue is paid for (0 = whoever comes)."
    venue_min_guests: Int!
    "What the booking costs the pod with every seat sold."
    venue_total: Float!
    ticket_price: Float!
    "The host's minimum paid guests; null when the pod has no go-ahead check."
    min_paid_guests: Int
    "The paid guests the MIN payout is worked out at."
    confirm_at_paid_guests: Int!
    max_paid_guests: Int!
    "When paid guests are counted against min_paid_guests (ISO); null without one."
    booking_cutoff_at: String
    "The reader's own take-home when the pod goes ahead, and with every seat sold."
    payout_min: Float!
    payout_max: Float!
    "CONFIRMED or CANCELLED once the cutoff is checked; null before."
    outcome: String
    "The reader's copy as a PDF, behind a signed link that lasts seven days."
    pdf_url: String!
  }

  extend type VenueSlotRequest {
    "Set when the request is a host's offer: Accept, Reject or Counter it."
    offer: VenueBookingOffer
  }

  extend type VenueSlotDecision {
    "Set when the request is a host's offer."
    offer: VenueBookingOffer
  }

  "A venue booking's money terms for Duncit staff: agreed once booked, on the table while pending."
  type VenueBookingTermsRow {
    slot_id: ID!
    pod_id: ID
    pod_title: String!
    start_at: String!
    end_at: String!
    "PENDING (waiting on an answer) or BOOKED."
    status: String!
    "The offer's state; null for a booking made before offers."
    offer_status: VenueOfferStatus
    "How the amount is read (VenueOfferModel, or the older booking's VenuePricingModel)."
    model: String!
    rate: Float!
    "The fewest guests the venue is paid for (0 when the booking has no minimum)."
    min_guests: Int!
    "The most guests (the pod's spots; 0 when unknown)."
    max_guests: Int!
    "What the venue was asked to provide."
    offerings: [String!]!
    "The note on the terms."
    note: String!
    "1 for the host's offer, +1 per counter (0 for a booking made before offers)."
    round: Int!
    "Whose move it is while pending."
    awaiting: VenueOfferParty
    "When the pending answer is due (ISO)."
    expires_at: String
    "Exactly what the venue is paid (at the most guests)."
    venue_payout: Float!
    "Duncit's commission: inside the agreed price when commission_inclusive, else on top of the venue's amount."
    platform_fee: Float!
    "What the host pays for the venue."
    total: Float!
    "The venue's GST sits inside the agreed price (false = added on top)."
    gst_inclusive: Boolean!
    "Duncit's commission comes out of the agreed price (false = added on top)."
    commission_inclusive: Boolean!
  }

  "Why a host's venue request is in front of them again."
  enum HostVenueRequestKind {
    "The venue sent its own terms; the host answers before they run out."
    COUNTERED
    "The venue turned the request down."
    REJECTED
    "Nobody answered in time, so the request cancelled itself."
    EXPIRED
    "The host turned the venue's counter down themselves (only on the slot request page, never in the list)."
    HOST_REJECTED
  }

  "The host's own last terms to a venue, to start a new request from."
  type HostVenueRequestTerms {
    model: VenueOfferModel!
    rate: Float!
    pets: Boolean!
    offerings: [String!]!
    note: String!
    space_label: String!
  }

  "A venue request waiting on the host, or one that ended without a booking."
  type HostVenueRequestUpdate {
    kind: HostVenueRequestKind!
    pod_id: ID!
    pod_title: String!
    pod_type: String!
    no_of_spots: Int!
    venue_id: ID!
    venue_name: String!
    "True for a venue the host chose themselves, rejected by Duncit: venue_id is empty."
    own_venue: Boolean!
    "The window that was asked for (ISO)."
    start_at: String!
    end_at: String!
    "The venue's words when it rejected the request."
    reason: String
    "When the counter arrived, or the request ended (ISO)."
    happened_at: String!
    "Seconds left to answer a counter before it cancels itself; null once the request has ended."
    auto_cancel_in_seconds: Int
    "Null on a request made before offers."
    terms: HostVenueRequestTerms
  }

  extend type Query {
    "The signed-in host's venue requests that need them: a counter to answer, or one rejected or cancelled in the last 7 days."
    hostVenueRequestUpdates: [HostVenueRequestUpdate!]!
    "Venues console: a venue's pending and booked holds with their money terms, newest first (at most 100)."
    adminVenueBookingTerms(venue_id: ID!, limit: Int): [VenueBookingTermsRow!]!
    "Prices an offer at a venue and checks it can be sent (venue open, time free, guests fit)."
    venueOfferQuote(
      venue_id: ID!
      offer: VenueOfferInput!
      "The pod's lead host, whose venue-offer pricing switches (GST and Duncit commission inclusive or on top) win over the venue's. The caller themself, or any host for pod staff and club admins. Omitted = the venue's own switches, then Finance's default."
      host_user_id: ID
      "Create Pod's ticket price and minimum paid guests: with them the result also carries the host's payout."
      pod_terms: VenueOfferPodTermsInput
    ): VenueOfferQuoteResult!
    "Venue owner: a counter to a pending offer, priced for that booking's own window before it is sent."
    venueCounterQuote(slot_id: ID!, terms: VenueOfferTermsInput!): VenueOfferQuoteResult!
    "Pod host: a counter-back to the venue's counter, priced before it is sent."
    hostCounterQuote(pod_id: ID!, terms: VenueOfferTermsInput!, pod_terms: VenueOfferPodTermsInput): VenueOfferQuoteResult!
    "Pod host: whether the venue's counter can be accepted with this ticket price and minimum, and what it pays them."
    hostAcceptQuote(pod_id: ID!, pod_terms: VenueOfferPodTermsInput): VenueOfferAcceptQuote!
    "Either side: an edit of its own latest counter, priced before it is saved."
    editCounterQuote(pod_id: ID!, terms: VenueOfferTermsInput!): VenueOfferQuoteResult!
    "Open hours, closed days and busy windows between two dates (YYYY-MM-DD, at most 62 days)."
    venueOfferCalendar(venue_id: ID!, from: String!, to: String!, space_label: String): VenueBookingCalendar!
    "A pod's venue offer, for its hosts and the venue's owner. Null when the pod has none."
    podVenueOffer(pod_id: ID!): VenueBookingOffer
  }

  extend type Mutation {
    "Venue owner answers a host's offer with its own terms (accept / reject: approveVenueSlotRequest / declineVenueSlotRequest). round: the round read."
    counterVenueOffer(slot_id: ID!, terms: VenueOfferTermsInput!, note: String, round: Int): VenueBookingOffer!
    "Host accepts the venue's counter: the booking is confirmed and the pod goes live."
    acceptVenueCounterOffer(pod_id: ID!, round: Int, pod_terms: VenueOfferPodTermsInput): VenueBookingOffer!
    "Host declines the venue's counter: the hold is released and the pod is venue-declined."
    rejectVenueCounterOffer(pod_id: ID!, reason: String, round: Int): Boolean!
    "Host answers the venue's counter with terms of their own; the venue answers next."
    counterVenueOfferAsHost(
      pod_id: ID!
      terms: VenueOfferTermsInput!
      note: String
      round: Int
      "The ticket price and minimum paid guests the host sends their terms with."
      pod_terms: VenueOfferPodTermsInput
    ): VenueBookingOffer!
    "Either side changes its own latest counter before the other side has seen it in the chat (else OFFER_SEEN). Priced again; the round moves on."
    editVenueOfferCounter(pod_id: ID!, terms: VenueOfferTermsInput!, note: String, round: Int!): VenueBookingOffer!
    "Either side takes back its own latest counter before the other side has seen it: the terms before it are back on the table."
    withdrawVenueOfferCounter(pod_id: ID!, round: Int!): VenueBookingOffer!
  }
`;
