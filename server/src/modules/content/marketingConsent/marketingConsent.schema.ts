export const marketingConsentTypeDefs = /* GraphQL */ `
  enum MarketingChannel {
    EMAIL
    WHATSAPP
    "Offers and news as phone or browser notifications. Booking updates and messages are not marketing."
    PUSH
  }

  "Where the signed-in person stands on marketing on one channel, and whether they ever said yes."
  type MarketingConsent {
    channel: MarketingChannel!
    "False when there is no address or number to write to."
    reachable: Boolean!
    "Whether marketing reaches them on this channel today."
    enabled: Boolean!
    "Whether they said yes themselves. False on a channel that was simply on from before they were asked."
    agreed: Boolean!
    agreed_at: String
    "Where they said yes: MWEB, NATIVE, WEBSITE or PORTAL. Empty when not agreed or not recorded."
    source: String!
    "The words they said yes to, as they read that day. Empty when it was not recorded."
    wording: String!
    "Fingerprint of those words."
    wording_version: String!
  }

  extend type Query {
    "The signed-in person's marketing choices, one row per channel."
    myMarketingConsents: [MarketingConsent!]!
  }

  extend type Mutation {
    "Say yes or no to marketing on one channel, for the signed-in person only."
    setMyMarketingConsent(channel: MarketingChannel!, agreed: Boolean!): [MarketingConsent!]!
  }
`;
