export const socialIntelTypeDefs = /* GraphQL */ `
  "Why a Social Intelligence read could not settle something. API problems (API_RESTRICTED, PERMISSION_MISSING, TOKEN_EXPIRED, RATE_LIMITED, TEMPORARY_ERROR, REAUTHORIZATION_REQUIRED) say nothing about the profile; INSUFFICIENT_EVIDENCE, CONFLICTING_EVIDENCE and UNVERIFIABLE_PROFILE describe it. UNVERIFIABLE_PROFILE is never proof that a profile is fake."
  type SocialIntelDiagnostic {
    code: String!
    provider: String!
    message: String!
    meta_code: Int
    meta_subcode: Int
    "Meta's request id (fbtrace_id), for a support ticket."
    trace_id: String
    retryable: Boolean!
    at: String!
  }

  type SocialIntelProfile {
    ig_user_id: String
    username: String!
    name: String!
    biography: String!
    website: String!
    profile_picture_url: String!
    "Null when Meta did not send it (never 0 for unknown)."
    followers: Int
    follows: Int
    media_count: Int
  }

  "One recent post and what the content rules read in it."
  type SocialIntelPost {
    media_id: String!
    permalink: String!
    timestamp: String
    media_type: String!
    excerpt: String!
    hashtags: [String!]!
    mentions: [String!]!
    booking_links: [String!]!
    prices: [String!]!
    event: Boolean!
    event_terms: [String!]!
    "ORGANIZER, CO_HOST, SPONSORED, PROMOTION (another organiser's event), GENERAL or UNCLEAR."
    role: String!
    "The words that decided the role."
    role_cues: [String!]!
    "PAST, UPCOMING or UNKNOWN."
    timing: String!
    city_match: Boolean!
    city_hashtag: Boolean!
    collaboration: Boolean!
    "Null when the likes are hidden or the field is unavailable."
    like_count: Int
    comments_count: Int
  }

  type SocialIntelEngagement {
    sample_size: Int!
    with_likes: Int!
    with_comments: Int!
    avg_likes: Float
    avg_comments: Float
    median_likes: Float
    median_comments: Float
    "(avg likes + avg comments) / followers x 100; null when either is unknown."
    engagement_rate_pct: Float
    posts_last_30_days: Int!
    posts_last_90_days: Int!
    posts_per_week: Float
    days_since_last_post: Int
    covers_90_days: Boolean!
    "REGULAR, IRREGULAR, SPARSE or UNKNOWN."
    consistency: String!
    "HIGH_RATE, COMMENT_HEAVY, LIKE_SPIKE, LIKES_HIDDEN: reasons for a person to look, not verdicts."
    anomalies: [String!]!
  }

  type SocialIntelProfileSignals {
    bio_city_match: Boolean!
    bio_booking_links: [String!]!
    "Published by the account itself; who answers them is not verified."
    bio_emails: [String!]!
    bio_phones: [String!]!
    bio_event_terms: [String!]!
  }

  type SocialIntelTotals {
    posts: Int!
    event_posts: Int!
    organizer_event_posts: Int!
    ticketed_organizer_posts: Int!
    promotion_posts: Int!
    sponsored_posts: Int!
    city_posts: Int!
    city_hashtag_posts: Int!
    collaboration_posts: Int!
  }

  type SocialIntelViaAccount {
    handle: String!
    provider: String!
  }

  enum SocialIntelPostFilter {
    ALL
    EVENTS
    OWN_EVENTS
    PROMOTIONS
  }

  "A public business or creator profile read through Instagram Business Discovery, analysed by the content and engagement rules."
  type SocialProfileIntelligence {
    username: String!
    "OK, NOT_READABLE (personal, private or no such username) or UNAVAILABLE (the API could not be asked)."
    status: String!
    profile: SocialIntelProfile
    fields_unavailable: [String!]!
    fetched_at: String
    from_cache: Boolean!
    "An older read shown because the fresh read failed; never used for scoring."
    stale: Boolean!
    diagnostics: [SocialIntelDiagnostic!]!
    via_account: SocialIntelViaAccount
    engagement: SocialIntelEngagement
    profile_signals: SocialIntelProfileSignals
    totals: SocialIntelTotals
    findings: [CrmLeadSocialFinding!]!
    engine_version: String!
    posts: [SocialIntelPost!]!
    post_total: Int!
    post_page: Int!
    post_page_size: Int!
  }

  type SocialIntelErrorCount {
    code: String!
    count: Int!
  }

  type SocialIntelUsageDay {
    day: String!
    requests: Int!
    ok: Int!
    not_readable: Int!
    cache_hits: Int!
    errors: [SocialIntelErrorCount!]!
  }

  type SocialIntelAccountHealth {
    id: ID!
    platform: String!
    provider: String!
    handle: String!
    name: String!
    status: String!
    health_ok: Boolean
    health_message: String!
    health_checked_at: String
    token_expires_at: String
    scopes: [String!]!
    "Business Discovery permissions the token lacks; empty when unknown (see scopes_known)."
    missing_permissions: [String!]!
    scopes_known: Boolean!
    "This is the account Business Discovery reads through."
    reads_profiles: Boolean!
  }

  type SocialIntelHealth {
    reader_account_id: ID
    accounts: [SocialIntelAccountHealth!]!
    days: [SocialIntelUsageDay!]!
    requests: Int!
    ok: Int!
    not_readable: Int!
    cache_hits: Int!
    errors: [SocialIntelErrorCount!]!
    "Requests Meta answered without an API error, in percent; null with no requests."
    success_rate_pct: Float
    hourly_budget: Int!
    used_this_hour: Int!
    breaker_open: Boolean!
    breaker_open_until: String
    snapshots: Int!
  }

  type SocialIntelSettings {
    media_sample: Int!
    cache_hours: Int!
    hourly_request_budget: Int!
    anomaly_rate_pct: Int!
    evidence_valid_days: Int!
    booking_domains: [String!]!
    event_terms: [String!]!
  }

  input SocialIntelSettingsInput {
    media_sample: Int!
    cache_hours: Int!
    hourly_request_budget: Int!
    anomaly_rate_pct: Int!
    evidence_valid_days: Int!
    booking_domains: [String!]!
    event_terms: [String!]!
  }

  extend type Query {
    "Read a public Instagram business or creator profile (username or profile link) and analyse its recent posts. city/area: the place to match captions and hashtags against. refresh: ask Meta even when a recent read is cached (costs a request)."
    marketingSocialProfileIntelligence(
      username: String!
      city: String
      area: String
      media_limit: Int
      refresh: Boolean
      post_filter: SocialIntelPostFilter
      post_page: Int
      post_page_size: Int
    ): SocialProfileIntelligence!
    "Connected account health, Business Discovery permissions, reads, errors and budget over the last days (1-30)."
    marketingSocialIntelHealth(days: Int): SocialIntelHealth!
    marketingSocialIntelSettings: SocialIntelSettings!
  }

  extend type Mutation {
    "Save the Social Intelligence settings (sample size, cache, hourly budget, anomaly threshold, evidence freshness, booking sites, event words)."
    saveMarketingSocialIntelSettings(input: SocialIntelSettingsInput!): SocialIntelSettings!
  }
`;
