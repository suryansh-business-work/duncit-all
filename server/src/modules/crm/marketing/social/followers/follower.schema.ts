import gql from 'graphql-tag';

/** Marketing → Direct Messages → Followers. Enum bodies are spelled out so codegen can read them. */
export const socialFollowerTypeDefs = gql`
  "How a follower is known: the network listed them, the network confirmed it about somebody who wrote to us, or a file of the network's own list."
  enum SocialFollowerSource {
    NETWORK
    CHAT
    FILE
  }

  "Whether the person follows the account now, or did until a whole list no longer had them."
  enum SocialFollowerState {
    FOLLOWING
    LEFT
  }

  "How a follower can be messaged: from here, by hand in the network's own app, or not at all."
  enum SocialFollowerReach {
    NOW
    BY_HAND
    NONE
  }

  "Why a follower can or cannot be messaged, and why one message of a send to several did not go."
  enum SocialFollowerReason {
    READY
    "Meta: an account may message only people who wrote to it first."
    NEVER_WROTE
    "Meta: they wrote too long ago."
    WINDOW_CLOSED
    "The account must be reconnected, or lacks the messaging permission."
    ACCOUNT_NOT_READY
    "X: the person does not take messages from this account."
    DMS_CLOSED
    "X: only their username is known, from a file."
    NO_ID
    "The network has no messages in its API."
    NO_API
    "They sent a stop word."
    OPTED_OUT
    "Marked by a person here."
    DO_NOT_MESSAGE
    "They do not follow any more."
    LEFT
    "Messaged from Followers too recently."
    TOO_SOON
    "A message to them is waiting already."
    ALREADY_QUEUED
    "The account's daily limit, or its hours, left no room for it in a day."
    DAILY_LIMIT
    "The server stopped while it was going out. It may have gone, and is not sent again."
    INTERRUPTED
    "Sending to several followers was switched off."
    SWITCHED_OFF
    "The network refused it; error says why."
    REFUSED
  }

  enum SocialFollowerMessageStatus {
    QUEUED
    SENDING
    SENT
    FAILED
    SKIPPED
    CANCELLED
  }

  "Sent from here to one person, from here to several, or by hand in the network's own app."
  enum SocialFollowerMessageWay {
    DIRECT
    BULK
    BY_HAND
  }

  "PARTIAL: not the whole list was read, so nobody was taken to have left."
  enum SocialFollowerReadStatus {
    RUNNING
    DONE
    PARTIAL
    FAILED
  }

  "Why an account's list cannot be read: the network gives none (add a file), reading it is off in Settings, a permission is missing, or the account must be reconnected."
  enum SocialFollowerBlock {
    FILE_ONLY
    SWITCHED_OFF
    NEEDS_PERMISSION
    RECONNECT
  }

  "Any hour, or between two times of day."
  enum SocialFollowerSchedule {
    ALWAYS
    BETWEEN
  }

  "A person who follows, or followed, a connected account."
  type SocialFollower {
    id: ID!
    account_id: ID!
    account_name: String!
    platform: SocialPlatform!
    "The network's id for the person; empty when only a file named them."
    external_id: String!
    username: String!
    name: String!
    avatar_url: String!
    "Their page on the network; empty when there is nothing to build it from."
    profile_url: String!
    "How many follow them; null where the network does not say."
    followers_count: Int
    verified: Boolean!
    state: SocialFollowerState!
    sources: [SocialFollowerSource!]!
    "When they followed; null where the network does not say."
    followed_at: String
    "When they were first on this list."
    first_seen_at: String
    left_at: String
    do_not_message: Boolean!
    "The last message sent to them from Followers, by hand included."
    last_messaged_at: String
    messages_sent: Int!
    reach: SocialFollowerReach!
    reason: SocialFollowerReason!
    "READY when they can be in a send to several followers; else why not."
    bulk_reason: SocialFollowerReason!
    "Their chat, when there is one."
    conversation_id: ID
    "Meta's messaging window, for a person who wrote; null otherwise."
    window_state: SocialWindowState
    window_closes_at: String
    "The longest message the network takes; null where it has none."
    max_length: Int
  }

  type SocialFollowerPage {
    rows: [SocialFollower!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One message to one follower."
  type SocialFollowerMessage {
    id: ID!
    "The send to several it belongs to; null for a message of its own."
    batch_id: ID
    follower_id: ID!
    account_id: ID!
    account_name: String!
    platform: SocialPlatform!
    username: String!
    name: String!
    text: String!
    way: SocialFollowerMessageWay!
    status: SocialFollowerMessageStatus!
    "Why it did not go; null when it did, or has not yet."
    reason: SocialFollowerReason
    "What the network said when it refused; empty otherwise."
    error: String!
    conversation_id: ID
    by_name: String!
    created_at: String
    "When a queued message goes, at the earliest."
    due_at: String
    finished_at: String
  }

  type SocialFollowerMessagePage {
    rows: [SocialFollowerMessage!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One reading of an account's followers, or one file of them."
  type SocialFollowerRead {
    id: ID!
    account_id: ID!
    account_name: String!
    platform: SocialPlatform!
    source: SocialFollowerSource!
    status: SocialFollowerReadStatus!
    "People on the list, new on it, back on it, and gone from it."
    found: Int!
    added: Int!
    returned: Int!
    left: Int!
    "Lines of a file with no usable username, or people the network would not answer about."
    skipped: Int!
    error: String!
    file_name: String!
    "Who asked for it; null for the scheduled reading."
    by_name: String
    started_at: String
    finished_at: String
  }

  type SocialFollowerReadPage {
    rows: [SocialFollowerRead!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "A connected account and how its list of followers is kept."
  type SocialFollowerAccount {
    id: ID!
    name: String!
    handle: String!
    avatar_url: String!
    platform: SocialPlatform!
    "How many follow it, as the network counts them."
    followers: Int!
    "How many of them are on the list here."
    listed: Int!
    "How many of those can be messaged from here now."
    reachable: Int!
    left_30_days: Int!
    "How this network's followers become known."
    list_source: SocialFollowerSource!
    can_message: Boolean!
    "Why its list cannot be read now; null when it can."
    block: SocialFollowerBlock
    missing_permission: String
    reading: Boolean!
    last_read: SocialFollowerRead
  }

  "How often the lists are read, and how many messages go out and when."
  type SocialFollowerSettings {
    auto_read: Boolean!
    read_every_hours: Int!
    check_chats: Boolean!
    x_followers: Boolean!
    x_read_limit: Int!
    bulk_enabled: Boolean!
    bulk_max: Int!
    bulk_gap_seconds: Int!
    bulk_person_gap_days: Int!
    bulk_schedule: SocialFollowerSchedule!
    bulk_from: String!
    bulk_to: String!
    account_daily_limit: Int!
  }

  "Every setting; a save replaces them all."
  input SocialFollowerSettingsInput {
    "Lists are read by themselves."
    auto_read: Boolean!
    "Hours between two readings of an account, 1 to 168."
    read_every_hours: Int!
    "Instagram is asked whether the people who wrote to us follow."
    check_chats: Boolean!
    "X's list is read. X charges for each follower it returns, and the account must be reconnected once to grant follows.read."
    x_followers: Boolean!
    "The most followers one reading asks X for, 100 to 20,000."
    x_read_limit: Int!
    "One message may be sent to several followers."
    bulk_enabled: Boolean!
    "The most people one such send reaches, 1 to 100."
    bulk_max: Int!
    "Seconds between two of its messages from one account, 10 to 600."
    bulk_gap_seconds: Int!
    "Days after a message in which the person is left out of one, 0 to 90; 0 leaves nobody out."
    bulk_person_gap_days: Int!
    bulk_schedule: SocialFollowerSchedule!
    "HH:mm, in the admin's time zone."
    bulk_from: String!
    "HH:mm, in the admin's time zone; not the same as bulk_from."
    bulk_to: String!
    "The most messages one account sends from Followers in 24 hours, 1 to 500."
    account_daily_limit: Int!
  }

  "One line of a file of followers."
  input SocialFollowerFileRow {
    "With or without its @. A line whose username no profile can have is left out and counted."
    username: String!
    name: String
    "When they followed, as an ISO date; left out when it is not one, or is still to come."
    followed_at: String
  }

  input ImportSocialFollowersInput {
    account_id: ID!
    file_name: String
    "True when the file is every follower of the account: whoever is not in it is then taken to have left. Ignored when a line had to be left out."
    whole_list: Boolean!
    "1 to 20,000 lines."
    rows: [SocialFollowerFileRow!]!
  }

  input SocialFollowerMessageInput {
    follower_id: ID!
    "{name} is their first name, or their @username."
    text: String!
    "Words with something left to fill in ([event date], ____) are refused with BAD_USER_INPUT, reason PLACEHOLDERS. true sends them as written: only when the sender says the brackets are meant."
    allow_placeholders: Boolean
  }

  input SocialFollowerBulkInput {
    "1 to bulk_max followers."
    follower_ids: [ID!]!
    "{name} is each person's first name, or their @username."
    text: String!
    "As for a message to one follower."
    allow_placeholders: Boolean
  }

  type SocialFollowerLeftOut {
    reason: SocialFollowerReason!
    count: Int!
  }

  "Who a message to several followers reaches, and who it leaves out."
  type SocialFollowerBulkPreview {
    chosen: Int!
    sendable: Int!
    left_out: [SocialFollowerLeftOut!]!
  }

  type SocialFollowerBulk {
    batch_id: ID!
    chosen: Int!
    "How many messages were queued."
    sendable: Int!
    left_out: [SocialFollowerLeftOut!]!
  }

  "A message that went, and the follower as they stand after it."
  type SocialFollowerSend {
    message: SocialFollowerMessage!
    follower: SocialFollower!
  }

  extend type Query {
    "Every connected account: how many follow it, how many of them are listed here, how many can be messaged now, and how its list is read."
    socialFollowerAccounts: [SocialFollowerAccount!]!
    "The followers of every account or of one network, newest on the list first. Those who left are listed only when filtered by state."
    socialFollowersTable(
      query: TableQueryInput
      platform: SocialPlatform
      "Only those who can be messaged from here now."
      reachable: Boolean = false
    ): SocialFollowerPage!
    "The log of messages: sent, waiting, refused, left out and sent by hand, newest first."
    socialFollowerMessagesTable(query: TableQueryInput): SocialFollowerMessagePage!
    "The log of readings and files, newest first."
    socialFollowerReadsTable(query: TableQueryInput): SocialFollowerReadPage!
    "Who a message to these followers would reach, before it is queued."
    socialFollowerBulkPreview(follower_ids: [ID!]!): SocialFollowerBulkPreview!
    socialFollowerSettings: SocialFollowerSettings!
  }

  extend type Mutation {
    "Read an account's followers from its network now. It goes on after the answer: reading turns false, and last_read says how it ended."
    readSocialFollowers(account_id: ID!): [SocialFollowerAccount!]!
    "Put the followers of a file on an account's list."
    importSocialFollowers(input: ImportSocialFollowersInput!): SocialFollowerRead!
    "Send one follower a message now. Only one whose reach is NOW."
    sendSocialFollowerMessage(input: SocialFollowerMessageInput!): SocialFollowerSend!
    "Record a message a person sent by hand in the network's own app. Nothing is sent."
    recordSocialFollowerMessage(input: SocialFollowerMessageInput!): SocialFollowerSend!
    "Queue one message for several followers. It goes only to those whose bulk_reason is READY, one by one."
    queueSocialFollowerMessages(input: SocialFollowerBulkInput!): SocialFollowerBulk!
    "Take back what of a send has not gone yet; how many messages that was."
    cancelSocialFollowerMessages(batch_id: ID!): Int!
    "Mark up to 200 followers Do not message, or take the mark off; how many changed."
    setSocialFollowersDoNotMessage(ids: [ID!]!, value: Boolean!): Int!
    updateSocialFollowerSettings(input: SocialFollowerSettingsInput!): SocialFollowerSettings!
  }
`;
