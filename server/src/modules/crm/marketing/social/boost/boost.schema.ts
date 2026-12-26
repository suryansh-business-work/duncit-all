import gql from 'graphql-tag';

/** Marketing → Social → Boosted Posts: an Instagram post run as a Meta ad from Duncit, and how it is doing. */
export const socialBoostTypeDefs = gql`
  "REACH shows the post to as many people as the budget buys; TRAFFIC brings visits to a link."
  enum SocialBoostGoal {
    REACH
    TRAFFIC
  }

  "PAUSED is made on Meta and spending nothing. ENDED ran its days."
  enum SocialBoostStatus {
    CREATING
    PAUSED
    STARTING
    ACTIVE
    FAILED
    ENDED
  }

  enum SocialBoostVerdict {
    NOT_STARTED
    IN_REVIEW
    REJECTED
    TOO_EARLY
    GOOD
    AVERAGE
    POOR
  }

  enum SocialBoostSegmentKind {
    AUDIENCE
    PLACEMENT
  }

  "A reason or a next step, as a code; value fills its one blank."
  type SocialBoostNote {
    code: String!
    value: String!
  }

  "One age-and-gender group, or one placement, and what it got."
  type SocialBoostSegment {
    kind: SocialBoostSegmentKind!
    label: String!
    spend: Float!
    impressions: Float!
    reach: Float!
    link_clicks: Float!
  }

  type SocialBoost {
    id: ID!
    account_name: String!
    permalink: String!
    caption: String!
    goal: SocialBoostGoal!
    link_url: String!
    "In the ad account's currency, in whole units."
    daily_budget: Float!
    days: Int!
    "What all its days may spend together; the network adds taxes on top."
    total_budget: Float!
    currency: String!
    city_names: String!
    age_min: Int!
    age_max: Int!
    status: SocialBoostStatus!
    "Why it could not be made or started; empty otherwise."
    error: String!
    created_at: String!
    activated_at: String
    end_at: String
    delivery_status: String!
    "When Meta last gave figures."
    read_at: String
    read_error: String!
    spend: Float!
    impressions: Float!
    reach: Float!
    link_clicks: Float!
    frequency: Float!
    verdict: SocialBoostVerdict!
    reasons: [SocialBoostNote!]!
    suggestions: [SocialBoostNote!]!
    segments: [SocialBoostSegment!]!
  }

  type SocialBoostTablePage {
    rows: [SocialBoost!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "What boosting needs before it can be used."
  type SocialBoostSetup {
    configured: Boolean!
    "Whether an Instagram account linked to a Facebook Page is connected."
    has_account: Boolean!
    currency: String!
    "The most all running boosts may spend a day, together."
    daily_cap: Float!
    "What the running boosts may spend a day already."
    committed: Float!
    error: String!
  }

  type SocialBoostCity {
    key: String!
    name: String!
    region: String!
  }

  type SocialBoostablePost {
    account_id: ID!
    account_name: String!
    media_id: String!
    caption: String!
    permalink: String!
    published_at: String!
  }

  input SocialBoostCityInput {
    key: String!
    name: String!
    region: String
  }

  input SocialBoostInput {
    "A fresh random key for each new boost; sending it again returns the same one."
    request_id: String!
    account_id: ID!
    media_id: String!
    goal: SocialBoostGoal!
    link_url: String
    daily_budget: Int!
    "What all its days may spend together, no more than daily_budget x days. Left out, it is daily_budget x days."
    total_budget: Int
    "Boosts made with the same key share budget_limit."
    budget_key: String
    "The most every boost with this budget_key may spend together; one that would pass it is refused."
    budget_limit: Int
    days: Int!
    cities: [SocialBoostCityInput!]!
    age_min: Int!
    age_max: Int!
  }

  extend type Query {
    socialBoostSetup: SocialBoostSetup!
    socialBoostablePosts: [SocialBoostablePost!]!
    socialBoostCities(q: String!): [SocialBoostCity!]!
    socialBoostsTable(query: TableQueryInput): SocialBoostTablePage!
    "One boost with its figures, verdict and suggestions. refresh asks Meta now."
    socialBoost(id: ID!, refresh: Boolean): SocialBoost!
  }

  extend type Mutation {
    "Makes the ad on Meta, paused. Spends nothing."
    createSocialBoost(input: SocialBoostInput!): SocialBoost!
    "Switches the ad on: this spends money from the ad account."
    startSocialBoost(id: ID!): SocialBoost!
    pauseSocialBoost(id: ID!): SocialBoost!
  }
`;
