import gql from 'graphql-tag';

/** Marketing → Social Accounts → Publish and Ideas: Buffer's composer, queue, calendar and ideas board. */
export const socialPublishTypeDefs = gql`
  "PENDING_APPROVAL waits for a reviewer's yes before it is SCHEDULED."
  enum SocialPublishStatus {
    DRAFT
    PENDING_APPROVAL
    SCHEDULED
    PUBLISHING
    PUBLISHED
    PARTIAL
    FAILED
  }

  enum SocialTargetStatus {
    PENDING
    PUBLISHED
    FAILED
  }

  enum SocialMediaType {
    IMAGE
    VIDEO
  }

  "How a post shows: in the feed (two or more media make a carousel), as a Reel, or as a 24-hour Story. Reels and Stories go to Instagram only."
  enum SocialPostType {
    FEED
    REEL
    STORY
  }

  "One network's own caption, in place of the post's text there."
  type SocialPostCaption {
    platform: SocialPlatform!
    text: String!
  }

  input SocialPostCaptionInput {
    platform: SocialPlatform!
    text: String!
  }

  "DRAFT saves it, SCHEDULE sends it at scheduled_at, NOW sends it straight away."
  enum SocialPublishMode {
    DRAFT
    SCHEDULE
    NOW
  }

  "APPROVALS is every post waiting for a decision, soonest scheduled first."
  enum SocialQueueView {
    QUEUE
    DRAFTS
    SENT
    APPROVALS
  }

  "PLANNED was written in Duncit; PUBLISHED was read back from a network."
  enum SocialCalendarKind {
    PLANNED
    PUBLISHED
  }

  enum SocialIdeaStatus {
    NEW
    USED
    DISMISSED
  }

  enum SocialIdeaFormat {
    TEXT
    IMAGE
    VIDEO
  }

  type SocialPublishTarget {
    account_id: ID!
    account_name: String!
    platform: SocialPlatform!
    status: SocialTargetStatus!
    permalink: String
    "Why this network refused the post; empty when it did not. On a target waiting to be tried again, why the last try failed."
    error: String
    "The post went out but its Instagram first comment did not; why. Empty when it went or there was none."
    first_comment_error: String
    published_at: String
  }

  "One picture or clip of a post, in the order they show."
  type SocialPostMedia {
    url: String!
    type: SocialMediaType!
    "Pixels and seconds the composer measured; null when it could not."
    width: Int
    height: Int
    duration_s: Float
  }

  "The social campaign a post is part of, as the post's card names it."
  type SocialPostCampaign {
    id: ID!
    "The network: a campaign stays on one."
    channel: SocialPlatform!
    name: String!
  }

  type SocialScheduledPost {
    id: ID!
    text: String!
    "Every piece of media in order; two or more make a carousel."
    media: [SocialPostMedia!]!
    "The first piece of media, for readers of one."
    media_url: String
    media_type: SocialMediaType
    status: SocialPublishStatus!
    scheduled_at: String
    published_at: String
    idea_id: String
    "The Reel Studio project the posted reel was cut in; empty for any other post."
    reel_project_id: String
    "The pod promotion this post was made for; empty for any other post."
    pod_id: String
    "The social campaign this post belongs to; empty for any other post."
    campaign_id: String
    "That campaign, by name; null for any other post."
    campaign: SocialPostCampaign
    "Instagram usernames invited as collaborators; the other networks ignore them."
    collaborators: [String!]!
    "What the team files the post under on the calendar."
    labels: [String!]!
    "Its last quality check; null when it never had one."
    quality: SocialQualityMark
    post_type: SocialPostType!
    "Per-network captions in place of text; empty when every network gets the same text."
    captions: [SocialPostCaption!]!
    "Posted under the Instagram feed post or reel once it is out; empty when there is none."
    first_comment: String!
    "Picture alt text and reel settings for Instagram; null when none were set."
    instagram: SocialInstagramPostOptions
    "A reviewer must say yes before it goes out."
    needs_approval: Boolean!
    "Why the reviewer sent it back; shown to the author on the draft."
    review_note: String
    "The marketing run that waits for (or recorded) the decision."
    approval_run_id: String
    targets: [SocialPublishTarget!]!
    created_at: String
    updated_at: String
  }

  type SocialCalendarItem {
    id: ID!
    kind: SocialCalendarKind!
    at: String!
    status: SocialPublishStatus!
    text: String!
    media_url: String
    media_count: Int!
    permalink: String
    platforms: [SocialPlatform!]!
    account_names: [String!]!
    "Only for a post read back from a network."
    engagement: Int
    "What the team files it under; empty for a post read back from a network."
    labels: [String!]!
    "Its last quality check; null when it never had one."
    quality: SocialQualityMark
  }

  "A post's last quality check, as a mark beside it."
  type SocialQualityMark {
    "0 to 100, from the scores of the quality parameters."
    score: Int!
    "The post, or the parameters it is judged by, changed since."
    stale: Boolean!
    checked_at: String!
  }

  type SocialQualityParameterScore {
    name: String!
    "0 to 10."
    score: Int!
    reason: String!
    "One concrete change; empty when there is nothing to change."
    fix: String!
  }

  "What the AI made of a post, on the quality parameters kept in the calendar's settings."
  type SocialPostQuality {
    "0 to 100: the average of the parameters' scores."
    score: Int!
    summary: String!
    parameters: [SocialQualityParameterScore!]!
    "The post's text rewritten with the fixes; empty when it needs no change."
    improved_text: String!
    checked_at: String!
    "The post, or the parameters, changed since it was checked."
    stale: Boolean!
  }

  type SocialQualityCheckResult {
    kind: SocialCalendarKind!
    id: ID!
    "Null when it could not be checked."
    quality: SocialPostQuality
    "Why it could not be checked."
    message: String
  }

  type SocialQualityParameterAverage {
    name: String!
    "0 to 10, across the posts it was judged on."
    average_score: Float!
    posts: Int!
  }

  type SocialQualityPlatformAverage {
    platform: SocialPlatform!
    posts: Int!
    "0 to 100."
    average_score: Int!
  }

  "One entry of the calendar, named."
  type SocialCalendarRef {
    kind: SocialCalendarKind!
    id: ID!
  }

  "How good the posts of a range are, from the checks already made."
  type SocialQualityReport {
    "The score a post should reach, from the calendar's settings."
    min_score: Int!
    "Every post in the range."
    posts: Int!
    "Posts with a check."
    checked: Int!
    "Checked posts that changed since."
    stale: Int!
    "Checked posts under min_score."
    below_min: Int!
    "0 to 100; null while nothing is checked."
    average_score: Int
    "Where each parameter stands, the weakest first."
    parameters: [SocialQualityParameterAverage!]!
    platforms: [SocialQualityPlatformAverage!]!
    "Up to five posts under min_score, the lowest first."
    weakest: [SocialCalendarItem!]!
    "Up to five posts at or over min_score, the highest first."
    best: [SocialCalendarItem!]!
    "Posts never checked, or changed since they were."
    to_check: [SocialCalendarRef!]!
  }

  "A time of the week posts go out at, in the admin's time zone."
  type SocialPostingTime {
    "Monday 1 to Sunday 7."
    weekday: Int!
    "HH:mm."
    time: String!
    "Null: every network."
    platform: SocialPlatform
  }

  "Hashtags kept under a name, to put into a post at once."
  type SocialHashtagGroup {
    name: String!
    "Without the # sign."
    hashtags: [String!]!
  }

  type SocialWeeklyGoal {
    platform: SocialPlatform!
    "Posts a week."
    posts: Int!
  }

  "Marketing › Social Calendar › Settings."
  type SocialCalendarSettings {
    "What every post is judged by, one sentence each."
    quality_parameters: [String!]!
    "Parameters Duncit offers ready-made."
    quality_parameter_library: [String!]!
    "A post scored below this is shown as needing work, 0 to 100."
    quality_min_score: Int!
    "Whether a post is checked by itself each time it is saved."
    quality_auto_check: Boolean!
    labels: [String!]!
    hashtag_groups: [SocialHashtagGroup!]!
    posting_times: [SocialPostingTime!]!
    weekly_goals: [SocialWeeklyGoal!]!
  }

  "An hour of the week past posts did best at."
  type SocialSuggestedTime {
    "Monday 1 to Sunday 7, in the admin's time zone."
    weekday: Int!
    "HH:mm."
    time: String!
    "Likes, comments and shares per post."
    average_engagement: Float!
    posts: Int!
  }

  "This week against a network's goal."
  type SocialGoalProgress {
    platform: SocialPlatform!
    goal: Int!
    "Out on the network this week, however they were posted."
    published: Int!
    "Waiting in Duncit for this week."
    planned: Int!
  }

  type SocialBulkItemResult {
    kind: SocialCalendarKind!
    id: ID!
    ok: Boolean!
    "Why this post was left as it was; null when it was not."
    message: String
  }

  "What became of every post of a bulk change."
  type SocialBulkResult {
    done: Int!
    failed: Int!
    results: [SocialBulkItemResult!]!
  }

  input SocialCalendarRefInput {
    "PLANNED for a post written in Duncit, PUBLISHED for one read back from a network."
    kind: SocialCalendarKind!
    "The post's id on the calendar."
    id: ID!
  }

  input SocialPostingTimeInput {
    "Monday 1 to Sunday 7, in the admin's time zone."
    weekday: Int!
    "HH:mm, 24 hours."
    time: String!
    "Left out: every network."
    platform: SocialPlatform
  }

  input SocialHashtagGroupInput {
    "The group's own name."
    name: String!
    "With or without the # sign."
    hashtags: [String!]!
  }

  input SocialWeeklyGoalInput {
    platform: SocialPlatform!
    "Posts a week."
    posts: Int!
  }

  "Only the parts given change."
  input SocialCalendarSettingsInput {
    "What every post is judged by, one sentence each."
    quality_parameters: [String!]
    "A post scored below this is shown as needing work."
    quality_min_score: Int
    "Check a post by itself each time it is saved. Every check is an AI call."
    quality_auto_check: Boolean
    "Labels offered for posts."
    labels: [String!]
    hashtag_groups: [SocialHashtagGroupInput!]
    posting_times: [SocialPostingTimeInput!]
    "One goal per network; a network without one has no goal."
    weekly_goals: [SocialWeeklyGoalInput!]
  }

  "A post as it stands in the composer, not saved yet."
  input SocialQualityDraftInput {
    "Where it is meant to go; empty when that is not decided."
    platforms: [SocialPlatform!]!
    text: String!
    "A network's own caption in place of the text there."
    captions: [SocialPostCaptionInput!]
    media: [SocialPostMediaInput!]
    post_type: SocialPostType
    first_comment: String
  }

  type SocialIdea {
    id: ID!
    title: String!
    caption: String!
    hashtags: [String!]!
    platforms: [SocialPlatform!]!
    format: SocialIdeaFormat!
    why: String
    brief: String
    status: SocialIdeaStatus!
    created_at: String
  }

  "How a trial reel reaches the followers: MANUAL (you share it) or SS_PERFORMANCE (Instagram shares it once it does well with non-followers)."
  enum SocialReelTrial {
    MANUAL
    SS_PERFORMANCE
  }

  "Settings only Instagram takes."
  type SocialInstagramPostOptions {
    "Read out by screen readers for every picture of a feed post or carousel."
    alt_text: String!
    "The reel's cover picture; empty when Instagram picks a frame."
    cover_url: String!
    "The frame used as the reel cover, in milliseconds from the start; null for Instagram's choice."
    thumb_offset_ms: Int
    "False when the reel shows on the Reels tab only, not on the profile grid."
    share_to_feed: Boolean!
    "The name the reel's original audio goes by; empty for Instagram's default."
    audio_name: String!
    "Set when the reel goes out as a trial, shown to non-followers first."
    trial: SocialReelTrial
  }

  "Settings only Instagram takes. Alt text goes on every picture of a feed post or carousel (at most 1000 characters); the rest applies only when the post goes out as a reel (post_type REEL, or FEED with one video). Kept only when an Instagram account is picked."
  input SocialInstagramPostOptionsInput {
    alt_text: String
    "A picture from Duncit's media (the media picker) shown as the reel cover; it wins over thumb_offset_ms."
    cover_url: String
    "The frame used as the cover, in milliseconds from the start, 0 to 900000."
    thumb_offset_ms: Int
    "False to keep the reel off the profile grid; true when omitted."
    share_to_feed: Boolean
    "A name for the reel's original audio, at most 100 characters."
    audio_name: String
    "Post as a trial reel, shown to non-followers first."
    trial: SocialReelTrial
  }

  input SocialPostMediaInput {
    url: String!
    type: SocialMediaType!
    "Pixels and seconds the composer measured, for the shape and length rules; omit when unknown."
    width: Int
    height: Int
    duration_s: Float
  }

  input SocialScheduledPostInput {
    text: String!
    "Every piece of media in order; when given it replaces media_url/media_type."
    media: [SocialPostMediaInput!]
    "One piece of media, for callers that send one."
    media_url: String
    media_type: SocialMediaType
    account_ids: [ID!]!
    mode: SocialPublishMode!
    "Required for SCHEDULE; optional on a DRAFT (it then shows on the calendar)."
    scheduled_at: String
    "The idea this post was written from; it is marked USED."
    idea_id: ID
    "The Reel Studio project this reel was cut in, so the studio can read the post's numbers back."
    reel_project_id: ID
    "The pod this post promotes (Publishing › Pod promotions)."
    pod_id: ID
    "The social campaign this post belongs to. Every link in it is then swapped for the campaign's own tracked one, unless it is saved as a draft. An edit that leaves it out keeps the one it had."
    campaign_id: ID
    "Instagram usernames to invite as collaborators, at most 3 (the Instagram API limit); only Instagram uses them."
    collaborators: [String!]
    "With SCHEDULE or NOW, parks the post as PENDING_APPROVAL and opens an approval run."
    needs_approval: Boolean
    "FEED when omitted. REEL (one video) and STORY (one picture or video) are refused for any network but Instagram."
    post_type: SocialPostType
    "A caption per network in place of text; one per network, and only those the post goes to are kept."
    captions: [SocialPostCaptionInput!]
    "Posted under the Instagram feed post or reel once it is out; kept only when an Instagram account is picked."
    first_comment: String
    "Picture alt text and reel settings for Instagram."
    instagram: SocialInstagramPostOptionsInput
    "What the team files it under, at most 10. An edit that leaves them out keeps the ones it had."
    labels: [String!]
    "Optional, on create: 8-100 letters, digits, dots, colons, dashes or underscores. The same person sending the same key again gets the post the first call made, not a second one; send a new key for each new post."
    idempotency_key: String
  }

  "Social Accounts › Guard: the limits every post must keep before it may be scheduled or sent (from the composer, MCP, campaigns, Pod promotion or agents), and the emergency stop."
  type SocialPublishGuard {
    "The emergency stop. While true nothing is sent: due posts wait in the queue, and posting now, sharing now and retrying are refused."
    stopped: Boolean!
    "Why publishing was stopped; empty when it runs."
    stop_reason: String!
    "Who stopped it; empty when it runs."
    stopped_by_name: String!
    stopped_at: String
    "At most this many posts to one account in any 24 hours (1-50)."
    daily_limit: Int!
    "Minutes that must lie between two posts to one account (0-1440); 0 lets them share a minute."
    min_interval_minutes: Int!
    "Days back and ahead a post is compared for the same picture or video and almost the same text (0-90); 0 turns both checks off."
    duplicate_window_days: Int!
    "How alike two captions may be, in percent (50-100), before the second is refused. Captions under 6 words are never compared."
    caption_similarity: Int!
    "Who last changed the guard; empty when nobody has."
    updated_by_name: String!
    updated_at: String
  }

  "The guard's limits to change; one left out or null keeps its value."
  input SocialPublishGuardInput {
    daily_limit: Int
    min_interval_minutes: Int
    duplicate_window_days: Int
    caption_similarity: Int
  }

  "What a dry run of a post found."
  type SocialPublishCheck {
    "True when the post could be saved as given."
    ok: Boolean!
    "Each thing that would keep it from being scheduled or sent; empty when ok."
    problems: [String!]!
  }

  input SocialIdeasInput {
    "What the ideas should be about; empty for anything on-brand."
    brief: String
    "Empty means the networks Duncit has accounts on."
    platforms: [SocialPlatform!]
    "1-10; 5 when missing."
    count: Int
  }

  extend type Query {
    "One list of posts written here. With platform, only those with a target on that network; omitted, every network."
    socialScheduledPosts(view: SocialQueueView!, platform: SocialPlatform): [SocialScheduledPost!]!
    socialScheduledPost(id: ID!): SocialScheduledPost!
    "Everything dated in [from, to): posts written here and posts read from the networks. With platform, only posts written here with a target on that network and posts read back from it; omitted, every network."
    socialCalendar(from: String!, to: String!, platform: SocialPlatform): [SocialCalendarItem!]!
    socialIdeas(status: SocialIdeaStatus): [SocialIdea!]!
    "The calendar's settings: quality parameters, posting times, labels, hashtag groups and weekly goals."
    socialCalendarSettings: SocialCalendarSettings!
    "The last quality check of one post, whole; null when it never had one."
    socialPostQuality(kind: SocialCalendarKind!, id: ID!): SocialPostQuality
    "How good the posts dated in [from, to) are, from the checks already made; with platform, only that network's."
    socialQualityReport(from: String!, to: String!, platform: SocialPlatform): SocialQualityReport!
    "The next posting times nothing is waiting for, soonest first; at most 20. With platforms, the times and posts of those networks."
    socialNextFreeTimes(platforms: [SocialPlatform!], count: Int): [String!]!
    "The hours of the week posts did best at over the last 90 days, for one network or all."
    socialSuggestedTimes(platform: SocialPlatform): [SocialSuggestedTime!]!
    "This week against each network's goal; empty without goals."
    socialWeeklyGoals: [SocialGoalProgress!]!
    "The Publishing Guard's limits and whether publishing is stopped."
    socialPublishGuard: SocialPublishGuard!
    "A dry run: every network rule and guard limit the post would be refused for, without saving or sending anything. id is the post being changed, so it is not compared with itself."
    socialPublishCheck(input: SocialScheduledPostInput!, id: ID): SocialPublishCheck!
  }

  extend type Mutation {
    createScheduledSocialPost(input: SocialScheduledPostInput!): SocialScheduledPost!
    updateScheduledSocialPost(id: ID!, input: SocialScheduledPostInput!): SocialScheduledPost!
    "Removes it from Duncit only; a post already out stays on the network."
    deleteScheduledSocialPost(id: ID!): Boolean!
    shareScheduledSocialPostNow(id: ID!): SocialScheduledPost!
    "Send the networks that refused it again; the ones it reached are left alone."
    retryScheduledSocialPost(id: ID!): SocialScheduledPost!
    generateSocialIdeas(input: SocialIdeasInput!): [SocialIdea!]!
    setSocialIdeaStatus(id: ID!, status: SocialIdeaStatus!): SocialIdea!
    deleteSocialIdea(id: ID!): Boolean!
    "A manager saves the calendar's settings; only the parts given change."
    saveSocialCalendarSettings(input: SocialCalendarSettingsInput!): SocialCalendarSettings!
    "Have the AI judge up to 10 posts on the calendar's quality parameters and keep the result. One that cannot be checked says why."
    checkSocialPostsQuality(posts: [SocialCalendarRefInput!]!): [SocialQualityCheckResult!]!
    "Have the AI judge a post that is not saved yet; nothing is kept."
    checkSocialDraftQuality(input: SocialQualityDraftInput!): SocialPostQuality!
    "Delete up to 100 posts. Without from_networks they go from Duncit only and a post already out stays on its network. With it (managers only) each is first taken down from its networks, which cannot be undone; a post a network refuses to delete stays, with the reason."
    deleteSocialCalendarPosts(posts: [SocialCalendarRefInput!]!, from_networks: Boolean): SocialBulkResult!
    "Move up to 100 drafts or waiting posts to one time, or each by shift_minutes (back when negative). Only a manager moves a post already cleared to go out."
    rescheduleSocialPosts(ids: [ID!]!, scheduled_at: String, shift_minutes: Int): SocialBulkResult!
    "Take up to 100 waiting posts back: drafts again, with no date and their approval closed."
    moveSocialPostsToDrafts(ids: [ID!]!): SocialBulkResult!
    "Add labels to up to 100 posts and take others off."
    labelSocialPosts(ids: [ID!]!, add: [String!], remove: [String!]): SocialBulkResult!
    "A manager changes the Publishing Guard's limits; only the limits given change."
    saveSocialPublishGuard(input: SocialPublishGuardInput!): SocialPublishGuard!
    "A manager stops all publishing at once (a reason is required) or starts it again. Posts due while stopped wait in the queue and go out, oldest first, once it starts again."
    setSocialPublishingStopped(stopped: Boolean!, reason: String): SocialPublishGuard!
  }
`;
