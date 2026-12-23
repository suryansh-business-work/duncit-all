export const venueReputationTypeDefs = /* GraphQL */ `
  "Where a venue's Google Business Profile link stands. Google numbers are shown only while CONNECTED or SYNC_FAILED."
  enum VenueGoogleState {
    NOT_CONNECTED
    VERIFICATION_REQUIRED
    API_ACCESS_PENDING
    CONNECTED
    SYNC_FAILED
    AUTHORIZATION_EXPIRED
  }

  "Where a review QR or link is placed. Scans and clicks are counted per placement."
  enum VenueReviewSource {
    VENUE
    TABLE
    POS_RECEIPT
    POD_COMPLETION
    VISIT
    NFC
  }

  enum VenueReplyStyle {
    PROFESSIONAL
    FRIENDLY
    CONCISE
  }

  "An owner reply waits for a person to approve it; approving sends it to Google. There is no auto-publish."
  enum VenueReplyStatus {
    PENDING_APPROVAL
    PUBLISHED
    REJECTED
  }

  enum VenueComplaintStatus {
    OPEN
    IN_PROGRESS
    RESOLVED
  }

  "A review-link button: Google's own review page, or Duncit feedback."
  enum VenueReviewTarget {
    GOOGLE
    FEEDBACK
  }

  "What a venue can rate. FOOD_BEVERAGE is asked only at a venue that serves food."
  enum VenueFeedbackCategory {
    FOOD_BEVERAGE
    SERVICE
    CLEANLINESS
    AMBIENCE
    VALUE
    ACCESSIBILITY
  }

  "The Duncit experience feedback is about: a pod at the venue the person checked in to."
  enum VenueFeedbackExperience {
    ATTENDANCE
  }

  type VenueReputationSettings {
    venue_id: ID!
    "The Google place the review link opens."
    google_place_id: String!
    "The venue's own AI switch. Off, everything still works by hand."
    ai_enabled: Boolean!
    brand_voice: String!
    reply_style: VenueReplyStyle!
    "Open a complaint for Duncit feedback of 2 stars or less."
    complaints_enabled: Boolean!
    changed_by: String!
    updated_at: String
  }

  input VenueReputationSettingsInput {
    google_place_id: String
    ai_enabled: Boolean
    brand_voice: String
    reply_style: VenueReplyStyle
    complaints_enabled: Boolean
  }

  type VenueGoogleStatus {
    state: VenueGoogleState!
    "Duncit has a Google OAuth client set up, so Connect Google can work."
    oauth_ready: Boolean!
    google_email: String!
    location_chosen: Boolean!
    location_title: String!
    place_id: String!
    "Google's own average, as Google last reported it. Never mixed with Duncit's rating."
    google_rating: Float
    google_review_count: Int
    metrics_at: String
    last_sync_at: String
    last_sync_error: String!
  }

  type VenueGoogleLocation {
    account_name: String!
    location_name: String!
    title: String!
    place_id: String!
    verified: Boolean!
    address: String!
  }

  "A Google review, read live from Google and not stored by Duncit."
  type VenueGoogleReview {
    name: String!
    reviewer: String!
    rating: Int!
    comment: String!
    created_at: String!
    updated_at: String!
    reply: String!
    reply_at: String
    "A reply is waiting for approval in Duncit."
    reply_pending: Boolean
  }

  type VenueGoogleReviewPage {
    reviews: [VenueGoogleReview!]!
    average_rating: Float
    total_reviews: Int
    next_page_token: String
  }

  type VenueReviewReply {
    id: ID!
    review_name: String!
    text: String!
    language: String!
    ai_drafted: Boolean!
    status: VenueReplyStatus!
    created_by: String!
    decided_by: String!
    decided_at: String
    publish_error: String!
    created_at: String
  }

  type VenueFeedbackCategoryRating {
    category: VenueFeedbackCategory!
    rating: Int!
  }

  input VenueFeedbackCategoryInput {
    category: VenueFeedbackCategory!
    rating: Int!
  }

  type VenueComplaintNote {
    text: String!
    by: String!
    at: String
  }

  type VenueComplaint {
    status: VenueComplaintStatus!
    assignee: String!
    notes: [VenueComplaintNote!]!
    resolved_at: String
  }

  "Duncit feedback as the venue sees it. The customer's first name only, and follow-up only with their consent."
  type VenueOwnerFeedback {
    id: ID!
    overall: Int!
    categories: [VenueFeedbackCategoryRating!]!
    comment: String!
    tags: [String!]!
    follow_up_consent: Boolean!
    customer_name: String!
    created_at: String
    complaint: VenueComplaint
  }

  type VenueOwnerFeedbackPage {
    items: [VenueOwnerFeedback!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input VenueComplaintInput {
    status: VenueComplaintStatus
    assignee: String
    note: String
  }

  type VenueStarCount {
    stars: Int!
    count: Int!
  }

  type VenueCategoryAverage {
    category: VenueFeedbackCategory!
    average: Float!
    count: Int!
  }

  type VenueFeedbackTheme {
    tag: String!
    count: Int!
  }

  type VenueRatingWeek {
    week_start: String!
    average: Float!
    count: Int!
  }

  type VenueSentiment {
    positive_pct: Float!
    neutral_pct: Float!
    negative_pct: Float!
  }

  type VenueComplaintCounts {
    open: Int!
    in_progress: Int!
    resolved: Int!
  }

  type VenueFeedbackStats {
    count: Int!
    average: Float!
    distribution: [VenueStarCount!]!
    categories: [VenueCategoryAverage!]!
    sentiment: VenueSentiment!
    positive_themes: [VenueFeedbackTheme!]!
    issues: [VenueFeedbackTheme!]!
    trend: [VenueRatingWeek!]!
    complaints: VenueComplaintCounts!
    "Categories averaging under 3.5 from at least 3 ratings: worked out without AI."
    improve_categories: [VenueFeedbackCategory!]!
  }

  type VenueReviewSourceStats {
    source: VenueReviewSource!
    scans: Int!
    google_clicks: Int!
    feedback_clicks: Int!
  }

  "Review-link counters. A Google click is someone opening Google's page, not a posted review."
  type VenueReviewLinkStats {
    scans: Int!
    google_clicks: Int!
    feedback_clicks: Int!
    sources: [VenueReviewSourceStats!]!
  }

  type VenueAiText {
    text: String!
    at: String
    cached: Boolean
  }

  type VenueReputationDashboard {
    venue_id: ID!
    from: String!
    to: String!
    feedback: VenueFeedbackStats!
    links: VenueReviewLinkStats!
    google: VenueGoogleStatus!
    settings: VenueReputationSettings!
    ai_insight: VenueAiText
  }

  type VenueReviewLink {
    source: VenueReviewSource!
    ref: String!
    url: String!
    "PNG, ready to download or print."
    qr_data_url: String!
  }

  "What a scanned review link shows: both Google's own review page and Duncit feedback, to everybody."
  type VenueReviewLanding {
    venue_id: ID!
    venue_name: String!
    cover_image_url: String!
    source: VenueReviewSource!
    google_review_url: String
  }

  type VenueFeedbackGiven {
    id: ID!
    venue_id: ID!
    experience: VenueFeedbackExperience!
    experience_id: ID!
    overall: Int!
    categories: [VenueFeedbackCategoryRating!]!
    comment: String!
    tags: [String!]!
    follow_up_consent: Boolean!
    created_at: String
    updated_at: String
  }

  type VenueFeedbackEligible {
    experience: VenueFeedbackExperience!
    experience_id: ID!
    title: String!
    at: String!
  }

  type MyVenueFeedback {
    venue_id: ID!
    categories: [VenueFeedbackCategory!]!
    eligible: [VenueFeedbackEligible!]!
    given: [VenueFeedbackGiven!]!
  }

  input VenueFeedbackInput {
    venue_id: ID!
    experience: VenueFeedbackExperience!
    experience_id: ID!
    overall: Int!
    categories: [VenueFeedbackCategoryInput!]
    comment: String
    tags: [String!]
    follow_up_consent: Boolean
  }

  type VenueFeedbackPublic {
    id: ID!
    overall: Int!
    comment: String!
    tags: [String!]!
    created_at: String
  }

  "The Duncit rating: Duncit feedback and food-order ratings only. Google's rating is never part of it."
  type VenueDuncitRating {
    venue_id: ID!
    average: Float!
    count: Int!
    feedback_count: Int!
    food_rating_count: Int!
    distribution: [VenueStarCount!]!
    recent: [VenueFeedbackPublic!]!
  }

  extend type Query {
    "Venue owner, a manager device or Duncit staff: the reputation dashboard for a period."
    venueReputationDashboard(venue_id: ID!, from: String!, to: String!, deviceSession: String): VenueReputationDashboard!
    "Venue owner, a manager device or Duncit staff: the venue's reputation settings."
    venueReputationSettings(venue_id: ID!, deviceSession: String): VenueReputationSettings!
    "Duncit feedback on the venue, newest first, 20 a page; filter by stars or complaint status."
    venueOwnerFeedback(venue_id: ID!, rating: Int, complaint: VenueComplaintStatus, page: Int, deviceSession: String): VenueOwnerFeedbackPage!
    "Venue owner, a manager device or Duncit staff: where the venue's Google Business Profile link stands."
    venueGoogleStatus(venue_id: ID!, deviceSession: String): VenueGoogleStatus!
    "The locations the connected Google account manages, to map one to this venue."
    venueGoogleLocations(venue_id: ID!, deviceSession: String): [VenueGoogleLocation!]!
    "One page of the mapped location's Google reviews, live from Google."
    venueGoogleReviews(venue_id: ID!, page_token: String, unanswered_only: Boolean, rating: Int, deviceSession: String): VenueGoogleReviewPage!
    "One Google review of the mapped location, live from Google."
    venueGoogleReview(venue_id: ID!, review_name: String!, deviceSession: String): VenueGoogleReview!
    "Owner replies waiting for approval (default), published or rejected."
    venueReviewReplies(venue_id: ID!, status: VenueReplyStatus, deviceSession: String): [VenueReviewReply!]!
    "A review link and its QR for one placement (table, receipt, NFC tag...)."
    venueReviewLink(venue_id: ID!, source: VenueReviewSource!, ref: String, deviceSession: String): VenueReviewLink!
    "Public: what a scanned review link shows. Counts the scan."
    venueReviewLanding(venue_id: ID!, src: String, ref: String): VenueReviewLanding!
    "Signed in: what the person may rate at this venue and what they already said."
    myVenueFeedback(venue_id: ID!): MyVenueFeedback!
    "Signed in: every venue feedback the person gave."
    myVenueFeedbackHistory: [VenueFeedbackGiven!]!
    "Public: the venue's Duncit rating and recent Duncit feedback."
    venueDuncitRating(venue_id: ID!): VenueDuncitRating!
  }

  extend type Mutation {
    "Venue owner, a manager device or Duncit staff: change the venue's reputation settings (review place, AI switch, brand voice, reply style, complaints)."
    saveVenueReputationSettings(venue_id: ID!, input: VenueReputationSettingsInput!, deviceSession: String): VenueReputationSettings!
    "Venue owner only: Google's sign-in page. The owner authorises Google themselves."
    venueGoogleConnectUrl(venue_id: ID!, login_hint: String): String!
    "Venue owner only: map a location of the connected Google account to this venue."
    chooseVenueGoogleLocation(venue_id: ID!, location_name: String!): VenueGoogleStatus!
    "Venue owner only: forget the Google account and withdraw Duncit's access. Replies already on Google stay."
    disconnectVenueGoogle(venue_id: ID!): VenueGoogleStatus!
    "AI: draft a reply to one Google review into the approval queue. Sends nothing to Google."
    draftVenueReviewReply(venue_id: ID!, review_name: String!, style: VenueReplyStyle, deviceSession: String): VenueReviewReply!
    "Write or edit a reply into the approval queue. Sends nothing to Google."
    saveVenueReviewReply(venue_id: ID!, review_name: String!, text: String!, deviceSession: String): VenueReviewReply!
    "The venue (never Duncit staff) approves one reply, which sends it to Google now."
    approveVenueReviewReply(venue_id: ID!, reply_id: ID!, deviceSession: String): VenueReviewReply!
    "Discard one reply waiting for approval. Nothing is sent to Google."
    rejectVenueReviewReply(venue_id: ID!, reply_id: ID!, deviceSession: String): VenueReviewReply!
    "The venue (never Duncit staff) takes its reply off a Google review."
    deleteVenueGoogleReply(venue_id: ID!, review_name: String!, deviceSession: String): Boolean!
    "Move a complaint (open, in progress, resolved), assign it to a staff member or add an internal note."
    updateVenueComplaint(venue_id: ID!, feedback_id: ID!, input: VenueComplaintInput!, deviceSession: String): VenueOwnerFeedback!
    "AI: next steps for one complaint, for the venue's staff."
    suggestVenueComplaintResolution(venue_id: ID!, feedback_id: ID!, deviceSession: String): String!
    "AI: improvement ideas from the last 90 days of Duncit feedback. The same feedback answers from the saved result."
    suggestVenueImprovements(venue_id: ID!, deviceSession: String): VenueAiText!
    "Public: count a press of the Google or the Duncit feedback button on a review link."
    recordVenueReviewClick(venue_id: ID!, target: VenueReviewTarget!, src: String): Boolean!
    "Signed in: give or edit feedback on a pod at the venue the person checked in to."
    submitVenueFeedback(input: VenueFeedbackInput!): VenueFeedbackGiven!
  }
`;
