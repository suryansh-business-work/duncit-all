export const timedOfferTypeDefs = /* GraphQL */ `
  "Who a timed offer is sent to."
  enum TimedOfferAudience {
    "Every active member."
    ALL
    "Members whose city is location_id."
    CITY
    "The members named in member_ids."
    MEMBERS
  }

  "A coupon that ends at a moment, announced with a countdown notification."
  type TimedOffer {
    "The coupon's id."
    id: ID!
    code: String!
    title: String!
    message: String!
    discount_pct: Float!
    audience: TimedOfferAudience!
    sent_at: String!
    expires_at: String
    "Still usable: switched on and not past its end."
    is_running: Boolean!
    "Members it was addressed to."
    recipient_count: Int!
    "Devices that accepted the push."
    delivered_count: Int!
    used_count: Int!
  }

  type TimedOfferTablePage {
    rows: [TimedOffer!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input SendTimedOfferInput {
    "One per send (a random id): sending it again answers with the first send and sends nothing."
    request_key: String!
    title: String!
    message: String!
    "The coupon code to create; it must not exist yet."
    code: String!
    discount_pct: Float!
    "How long the offer runs from now."
    duration_minutes: Int!
    audience: TimedOfferAudience!
    location_id: ID
    member_ids: [ID!]
    per_user_limit: Int
    max_uses: Int
    min_order_amount: Float
  }

  "A code the signed-in member can use now."
  type MyCoupon {
    id: ID!
    code: String!
    description: String!
    discount_pct: Float!
    min_order_amount: Float!
    valid_until: String
    "Seconds until it ends, as the server counts them."
    expires_in_seconds: Int
    "Set on a code that came as a timed offer."
    offer_title: String
    offer_message: String
  }

  extend type Query {
    "Loyalty: the timed offers that were sent."
    timedOffersTable(query: TableQueryInput): TimedOfferTablePage!
    myCoupons: [MyCoupon!]!
  }

  extend type Mutation {
    "Create the coupon and push the offer to its audience, at once. Members who switched promotional push off get it in their inbox only."
    sendTimedOffer(input: SendTimedOfferInput!): TimedOffer!
  }
`;
