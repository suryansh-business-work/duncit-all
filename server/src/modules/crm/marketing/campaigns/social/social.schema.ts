export const campaignSocialTypeDefs = /* GraphQL */ `
  "A figure a network keeps about a post or an account. Every one is a count, except the two watch times, which are seconds."
  enum SocialMetric {
    "How often it was seen."
    VIEWS
    "People who saw it."
    REACH
    "Likes, comments, shares and saves together, or the network's own total."
    ENGAGEMENT
    LIKES
    COMMENTS
    SHARES
    SAVES
    "Taps on a link, as the network counts them. The campaign's own links are counted by Duncit."
    LINK_CLICKS
    "Taps anywhere on the post."
    POST_CLICKS
    PROFILE_VISITS
    FOLLOWS
    VIDEO_VIEWS
    WATCH_TIME_S
    AVG_WATCH_S
  }

  "Why a figure is not there. A figure nobody gave is never a zero."
  enum SocialMetricGap {
    "The network does not count it for this kind of post."
    NOT_SUPPORTED
    "The connection was not given the permission: reconnect the account to see it."
    MISSING_PERMISSION
    "The account's access has expired."
    RECONNECT
    "The account is no longer connected."
    DISCONNECTED
    "No account of the network is connected."
    NO_ACCOUNT
    "The network's app is not set up in the Tech portal."
    NOT_CONFIGURED
    "The API it comes from is switched off in the network's developer console."
    API_NOT_ENABLED
    "The API version the app is pinned to was retired."
    API_VERSION
    "The app's plan does not include it, or its credits ran out."
    ACCESS_LEVEL
    "The network keeps it for a while, and that has passed."
    TOO_OLD
    "Too few people saw it for the network to say."
    NOT_ENOUGH_DATA
    "Not reported yet."
    NOT_YET
    "The network was asked too often; it is asked again later."
    RATE_LIMITED
    "The network no longer has the post."
    POST_NOT_FOUND
    "The network never said which post this became."
    NO_POST_ID
    "The network could not be reached."
    UNAVAILABLE
  }

  "One figure: its value, or why there is none and what to do about it."
  type SocialCampaignFigure {
    metric: SocialMetric!
    "Null when the network gives none."
    value: Float
    gap: SocialMetricGap
    "In plain words; empty when the value is there."
    why: String!
    "How many of the posts (or days of an account) it was read from."
    posts: Int!
  }

  "When a post of a campaign goes out: at its own time, or with the campaign when it has none."
  type SocialCampaignPlan {
    post_id: ID!
    scheduled_at: String
  }

  "What a campaign of posts holds, beside what every campaign has."
  type SocialCampaignContent {
    goal: String!
    account_ids: [ID!]!
    "A reviewer must say yes to each post before it goes out."
    needs_approval: Boolean!
    "Its posts in order, each with a time of its own or none."
    plan: [SocialCampaignPlan!]!
    "Its posts as Publishing has them: a draft with the links as they were typed, anything else with the campaign's own."
    posts: [SocialScheduledPost!]!
    "When the network was last asked about it."
    insights_at: String
  }

  extend type CampaignDetail {
    social: SocialCampaignContent
  }

  extend type Campaign {
    "Its posts that the network no longer has, once for each account they were on: somebody deleted or archived them there. Always 0 for a campaign that writes to people."
    deleted_posts: Int!
  }

  "Posts of one network's campaigns that were taken down there, and that nobody has acknowledged."
  type SocialCampaignDeletedPosts {
    channel: CampaignChannel!
    count: Int!
  }

  "One post on one account."
  type SocialCampaignPostInsights {
    post_id: ID!
    account_id: ID!
    account_name: String!
    text: String!
    media_url: String!
    permalink: String!
    published_at: String!
    read_at: String
    "When the network was last asked and still had it."
    last_seen_at: String
    "When Duncit noticed that the network no longer has it: deleted or archived there. Null while it is up, or while the network cannot be asked. No network says who did it."
    deleted_at: String
    "When somebody in the console said they had seen that."
    deletion_acknowledged_at: String
    "Engagement over reach, or over views where the network gives no reach, in percent."
    engagement_rate: Float
    figures: [SocialCampaignFigure!]!
  }

  "What one day added, in the admin's time zone. A figure is null on a day the network was not heard from."
  type SocialCampaignTrendPoint {
    day: String!
    views: Float
    reach: Float
    engagement: Float
    likes: Float
    comments: Float
    shares: Float
    saves: Float
    link_clicks: Float
    "How often the campaign's links were followed that day, counted by Duncit."
    clicks: Int!
    "By how many people."
    visitors: Int!
    "Followers of the campaign's accounts together; null before any count."
    followers: Int
  }

  "A tracked link of the campaign and everything it brought."
  type SocialCampaignLink {
    short_link_id: ID!
    "Where it leads."
    url: String!
    "What the posts say instead."
    short_url: String!
    label: String!
    clicks: Int!
    "Different people who followed it."
    people: Int!
    signups: Int!
    pod_views: Int!
    checkouts: Int!
    "Pods joined after following it, inside the attribution window."
    bookings: Int!
    "Payments credited to it."
    payments: Int!
    revenue: Float!
    last_at: String
  }

  type SocialCampaignLinkTotals {
    clicks: Int!
    "Different people over all of its links."
    people: Int!
    "Sign-ups, bookings and other payments."
    conversions: Int!
    revenue: Float!
    read_at: String
  }

  "What an account itself did on one day. Reach is that day's people: somebody reached on two days is in both."
  type SocialCampaignAccountDay {
    day: String!
    views: Float
    reach: Float
    engagement: Float
    profile_visits: Float
    link_clicks: Float
    follows: Float
  }

  type SocialCampaignAccount {
    account_id: ID!
    name: String!
    handle: String!
    avatar_url: String!
    "Null once it is no longer connected."
    status: SocialAccountStatus
    followers: Int
    followers_at_launch: Int
    followers_gained: Int
    "Its days since the campaign started, added up."
    figures: [SocialCampaignFigure!]!
    days: [SocialCampaignAccountDay!]!
  }

  "Everything the network, the links and the accounts say of a campaign of posts."
  type SocialCampaignInsights {
    id: ID!
    channel: CampaignChannel!
    "When the network was last asked; null before the first time."
    read_at: String
    "Being read now."
    reading: Boolean!
    "When it is asked again; null once its posts are too old for that."
    next_read_at: String
    engagement_rate: Float
    "All of its posts together. Somebody who saw two of them is in the reach of both."
    figures: [SocialCampaignFigure!]!
    posts: [SocialCampaignPostInsights!]!
    trend: [SocialCampaignTrendPoint!]!
    links: [SocialCampaignLink!]!
    link_totals: SocialCampaignLinkTotals!
    accounts: [SocialCampaignAccount!]!
    "How the comments on its posts read, once the accounts' sync has brought them in."
    sentiment: SocialSentimentSummary!
  }

  "Whether a figure can be read with the accounts that are connected now."
  type SocialCampaignAvailability {
    metric: SocialMetric!
    available: Boolean!
    gap: SocialMetricGap
    "What to do about it, in plain words; empty when it can be read."
    why: String!
  }

  "Something to put right on a network."
  type SocialCampaignFix {
    gap: SocialMetricGap!
    why: String!
    "The accounts it is about, by name; empty when it is the whole network."
    accounts: [String!]!
  }

  "One network, as the campaign pages need to know it."
  type SocialCampaignNetwork {
    channel: CampaignChannel!
    can_publish: Boolean!
    "Its app is set up in the Tech portal."
    configured: Boolean!
    "The Tech portal's category of that app."
    category: String!
    "Connected accounts that work."
    accounts: Int!
    "Accounts that have to be connected again."
    expired: Int!
    "What can be read of a post."
    figures: [SocialCampaignAvailability!]!
    "What can be read of an account, by the day."
    account_figures: [SocialCampaignAvailability!]!
    missing: [SocialCampaignFix!]!
  }

  "One post of a campaign. Every link in it becomes the campaign's own tracked one when it goes out."
  input SocialCampaignPostInput {
    "Set to change a post of this campaign that has not gone out."
    id: ID
    text: String
    "Every piece of media in order; two or more make a carousel."
    media: [SocialPostMediaInput!]
    "FEED when omitted. REEL and STORY are Instagram's alone."
    post_type: SocialPostType
    "Posted under an Instagram post once it is out."
    first_comment: String
    "Instagram usernames to invite, at most 3."
    collaborators: [String!]
    "The idea it was written from."
    idea_id: ID
    "The Reel Studio project its reel was cut in."
    reel_project_id: ID
    "The pod it promotes."
    pod_id: ID
    "A time of its own, ISO; without one it goes out when the campaign does."
    scheduled_at: String
  }

  input SocialCampaignInput {
    "Set to change a saved campaign nothing of which is out."
    id: ID
    "The network. A campaign stays on it."
    channel: CampaignChannel!
    name: String!
    description: String
    "What it is meant to bring in, in a few words."
    goal: String
    "Connected accounts of the network."
    account_ids: [ID!]
    "In order. A saved post left out is deleted."
    posts: [SocialCampaignPostInput!]
    "A reviewer must say yes to each post. Always so for a marketing editor's."
    needs_approval: Boolean
    schedule: CampaignScheduleInput!
  }

  extend type Query {
    "Each social network: whether posts can go out on it, how many accounts are connected, which of its own figures can be read, and what to put right."
    socialCampaignNetworks: [SocialCampaignNetwork!]!
    "Everything known of a campaign of posts: its totals, each post, each day, each link and each account, and for every missing figure why."
    socialCampaignInsights(channel: CampaignChannel!, id: ID!): SocialCampaignInsights!
    "How many posts of each network's campaigns were taken down there and not acknowledged yet. A network with none is left out."
    socialCampaignDeletedPosts: [SocialCampaignDeletedPosts!]!
  }

  extend type Mutation {
    "Save a campaign of posts on one network, and publish it now, schedule it or keep it as a draft. A marketing editor's posts wait for approval."
    saveSocialCampaign(input: SocialCampaignInput!): Campaign!
    "Ask the network about a campaign's posts now, whether it still has them included, and bring its links and its state up to date."
    refreshSocialCampaignInsights(id: ID!): SocialCampaignInsights!
    "Say that the deleted posts of a campaign have been seen. They stay marked as deleted; they are no longer counted as news."
    acknowledgeSocialCampaignDeletions(id: ID!): SocialCampaignInsights!
    "Say that every deleted post of one network's campaigns has been seen, as the sidebar's Mark all as seen does. Returns how many were still counted."
    acknowledgeSocialChannelDeletions(channel: CampaignChannel!): Int!
  }
`;
