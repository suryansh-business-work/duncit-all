export const hostVenueTypeDefs = /* GraphQL */ `
  "Where Duncit's review of an external venue stands."
  enum HostVenueReviewStatus {
    PENDING
    APPROVED
    REJECTED
  }

  "Whether Google knows an external venue. UNAVAILABLE: the check could not run."
  enum HostVenueGoogleStatus {
    FOUND
    NOT_FOUND
    UNAVAILABLE
  }

  "Why a reviewer rejected an external venue. OTHER needs the reviewer's own words."
  enum HostVenueRejectReason {
    NOT_ENOUGH_DETAILS
    NO_PHOTOS
    UNSUITABLE
    NOT_FOUND
    OTHER
  }

  "One earlier decision on this pod's external venue."
  type HostVenueReviewRound {
    status: HostVenueReviewStatus!
    decided_at: String!
    decided_by_name: String!
    reason_codes: [HostVenueRejectReason!]!
    note: String!
    "What the host had sent that time."
    venue_name: String!
    venue_address: String!
  }

  "What Create a Pod needs to offer the venue choice."
  type HostVenueOptions {
    "False while no external-venue commission rate is configured: the choice is not shown."
    own_venue_enabled: Boolean!
    "Duncit's commission percent for this host on a Duncit approved venue."
    duncit_venue_commission_pct: Float!
    "Duncit's commission percent for this host at an external venue; null when not offered."
    own_venue_commission_pct: Float
    "False: no Google search, the host types the address."
    google_search_enabled: Boolean!
    "How many venue photos the host may upload."
    max_images: Int!
  }

  "One Google suggestion for what the host has typed. Show it with Google Maps attribution."
  type HostVenuePlaceSuggestion {
    place_id: String!
    primary_text: String!
    secondary_text: String!
  }

  "A Google photo, read live. Show the author beside it; never store it."
  type HostVenuePlacePhoto {
    url: String!
    author_name: String!
    author_url: String
  }

  "What Google says about a place right now. Only place_id may be stored."
  type HostVenueGooglePlace {
    place_id: String!
    name: String!
    address: String!
    maps_url: String
    is_business: Boolean!
    business_status: String
    photos: [HostVenuePlacePhoto!]!
  }

  "An external venue the host chose and manages: one Duncit has not onboarded."
  input HostVenueInput {
    "The venue's name, in the host's words (2 to 120 characters)."
    name: String!
    "Typed address (5 to 300 characters); required without google_place_id."
    address: String
    "Nearby landmark, up to 120 characters."
    landmark: String
    "The Google place the host picked, if any."
    google_place_id: String
    "The photos of the venue the host uploaded."
    image_urls: [String!]
  }

  "An external venue on a pod: one Duncit has not onboarded, does not own and does not manage."
  type PodHostVenue {
    name: String!
    address: String!
    landmark: String!
    google_place_id: String
    image_urls: [String!]!
    review_status: HostVenueReviewStatus!
    "True once the pod's date passed without an approval: it cannot be sent again."
    closed: Boolean!
    "Opens the place in Google Maps."
    maps_url: String!
    "Why Duncit rejected it; the pod's hosts and staff only."
    rejection_reason: String
    "Commission percent frozen on this pod; the pod's hosts and staff only."
    commission_pct: Float
  }

  extend type Pod {
    "Set when the pod is at an external venue rather than a Duncit approved one."
    host_venue: PodHostVenue
  }

  "One external venue the host used before, to fill Create a Pod again. Only what they entered and the place_id."
  type SavedHostVenue {
    id: ID!
    name: String!
    address: String!
    landmark: String!
    google_place_id: String
    image_urls: [String!]!
    "How Duncit answered the latest time it was sent."
    review_status: HostVenueReviewStatus!
    maps_url: String!
    last_used_at: String!
  }

  "One row of the Pods console's external venue review queue."
  type HostVenueReviewRow {
    "The pod's document id."
    id: ID!
    pod_code: String!
    pod_title: String!
    host_name: String!
    venue_name: String!
    venue_address: String!
    city_name: String!
    pod_date_time: String!
    submitted_at: String!
    review_status: HostVenueReviewStatus!
    "AI's advisory confidence (0 to 100) that the venue exists; null when not scored."
    ai_confidence: Int
    google_status: HostVenueGoogleStatus
  }

  type HostVenueReviewTable {
    rows: [HostVenueReviewRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One review request in full."
  type HostVenueReview {
    row: HostVenueReviewRow!
    landmark: String!
    google_place_id: String
    image_urls: [String!]!
    maps_url: String!
    commission_pct: Float!
    ai_summary: String!
    ai_checked_at: String
    google_checked_at: String
    "What the host reads: the chosen reasons in their language, then the note."
    rejection_reason: String!
    reason_codes: [HostVenueRejectReason!]!
    "The reviewer's own words."
    note: String!
    "Every decision so far, oldest first."
    rounds: [HostVenueReviewRound!]!
    decided_at: String
    decided_by_name: String!
    "Google's current record of the place, read live; null when there is none."
    google_place: HostVenueGooglePlace
  }

  extend type Query {
    "Whether the signed-in host may use an external venue, and both commission rates."
    hostVenueOptions: HostVenueOptions!
    "Host: the external venues they used before, one per place, latest first (at most 20)."
    myHostVenues: [SavedHostVenue!]!
    "Host: Google places and addresses matching the typed text (3+ characters), near the chosen city."
    hostVenuePlaceSearch(query: String!, session_token: String!, location_id: ID): [HostVenuePlaceSuggestion!]!
    "Host: Google's record and photos of one picked place, read live."
    hostVenuePlace(place_id: String!, session_token: String): HostVenueGooglePlace
    "Pods console: the queue of pods at external venues."
    hostVenueReviewsTable(query: TableQueryInput): HostVenueReviewTable!
    "Pods console: one request with the AI and Google checks."
    hostVenueReview(pod_doc_id: ID!): HostVenueReview!
  }

  extend type Mutation {
    """
    Approve (the pod goes on sale) or reject an external venue. A rejection needs at
    least one of \`reasons\`; \`reason\` is the reviewer's own words (up to 500
    characters), required with OTHER. The host is told both.
    """
    decideHostVenueReview(
      pod_doc_id: ID!
      approve: Boolean!
      reasons: [HostVenueRejectReason!]
      reason: String
    ): HostVenueReview!
    "Run the Google and AI checks again."
    recheckHostVenueReview(pod_doc_id: ID!): HostVenueReview!
  }
`;
