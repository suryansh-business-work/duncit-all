import gql from 'graphql-tag';

/** Marketing → Social Calendar: what the networks say of one post once it is out. */
export const socialPostInsightsTypeDefs = gql`
  "What one network says of a post that is out on it."
  type SocialPostInsights {
    account_id: ID!
    "Empty once the account is no longer connected."
    account_name: String!
    platform: SocialPlatform!
    "The post there; empty when the network gave no address."
    permalink: String!
    published_at: String
    "The post as the account's sync read it back, for socialPost (its usual numbers, AI analysis and comments); null until the sync has."
    synced_post_id: ID
    "When it was noticed that the network no longer has it, for a post of a campaign; null while it does."
    deleted_at: String
    "When the network last gave figures; null when it never has."
    read_at: String
    "Why the network gave none when it was last asked, so the figures are those of read_at; empty when it did."
    read_error: String!
    "Engagement out of reach, or out of views where there is no reach, as a percentage; null when that is not known."
    engagement_rate: Float
    "Every figure, each with its value or why there is none."
    figures: [SocialCampaignFigure!]!
  }

  extend type Query {
    "What each network says of a post on the calendar that is out: one entry per account it is out on, none before it is. The network is asked when its last figures are over 15 minutes old; with refresh, when they are over a minute old."
    socialPostInsights(
      "PLANNED for a post written in Duncit, PUBLISHED for one read back from a network."
      kind: SocialCalendarKind!
      "The post's id on the calendar."
      id: ID!
      "Ask the network now."
      refresh: Boolean = false
    ): [SocialPostInsights!]!
  }
`;
