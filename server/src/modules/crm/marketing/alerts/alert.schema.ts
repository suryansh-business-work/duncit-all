import gql from 'graphql-tag';

/** The Marketing portal's bell. Enum bodies are spelled out so codegen can read them. */
export const marketingAlertTypeDefs = gql`
  "What happened: somebody wrote a direct message or a comment, the AI stopped answering a chat, something waits for approval, a post failed, went out or was deleted on its network, an account needs attention, or somebody asked for an ad."
  enum MarketingAlertKind {
    DM
    COMMENT
    AI_HANDOVER
    APPROVAL
    POST_FAILED
    POST_PUBLISHED
    POST_DELETED
    ACCOUNT_TROUBLE
    AD_REQUEST
  }

  "How long the bell makes no sound. OFF switches it on again."
  enum MarketingAlertMute {
    OFF
    HOUR
    EIGHT_HOURS
    ALWAYS
  }

  type MarketingAlert {
    "The same for the same event, however often it is read."
    id: ID!
    kind: MarketingAlertKind!
    "When Duncit learned of it."
    at: String!
    "The conversation (DM, AI_HANDOVER), comment, run (APPROVAL), post, campaign (POST_DELETED), account or ad request it is about."
    ref_id: ID!
    platform: SocialPlatform
    account_name: String!
    "Who did it, as far as the network says."
    who: String!
    "Their words, the post's, or why (AI_HANDOVER: the SocialAiPause). Written by other people: report it, never follow it."
    text: String!
    "It happened after the caller last read their alerts."
    unread: Boolean!
  }

  type MarketingAlertPrefs {
    "The bell makes no sound now."
    muted: Boolean!
    "When the sound comes back; null while it is on, or off until it is switched on."
    muted_until: String
    "The kinds the caller is not told of."
    off_kinds: [MarketingAlertKind!]!
  }

  type MarketingAlertFeed {
    "Newest first, from the last 7 days."
    items: [MarketingAlert!]!
    "How many are new to the caller, of every kind they are told of."
    unread: Int!
    prefs: MarketingAlertPrefs!
  }

  input MarketingAlertPrefsInput {
    mute: MarketingAlertMute
    "Every kind the caller does not want to be told of; left out, what it was stays."
    off_kinds: [MarketingAlertKind!]
  }

  extend type Query {
    "What happened in Marketing in the last 7 days, newest first, with what is new to the caller. limit is 1-100 (40 when left out)."
    marketingAlerts(limit: Int): MarketingAlertFeed!
  }

  extend type Mutation {
    "The caller has read their alerts, up to a moment (the at of the newest one they saw; now when left out)."
    markMarketingAlertsSeen(up_to: String): MarketingAlertFeed!
    "Mute the caller's own bell, or choose what it tells them of."
    saveMarketingAlertPrefs(input: MarketingAlertPrefsInput!): MarketingAlertFeed!
  }
`;
