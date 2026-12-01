import gql from 'graphql-tag';

/** Marketing → Direct Messages. Enum bodies are spelled out so codegen can read them. */
export const socialChatTypeDefs = gql`
  "What a file sent in a chat is."
  enum SocialChatAttachmentKind {
    IMAGE
    VIDEO
    AUDIO
    FILE
  }

  "What the AI read a chat as."
  enum SocialChatLabel {
    HOT_LEAD
    INTERESTED
    SUPPORT
    COMPLAINT
    GENERAL
    SPAM
  }

  "The days a chat review or export covers, in the admin's time zone. CUSTOM takes from and to."
  enum SocialChatPeriod {
    TODAY
    YESTERDAY
    LAST_7_DAYS
    LAST_30_DAYS
    CUSTOM
    ALL
  }

  enum SocialChatExportFormat {
    CSV
    JSON
    TXT
  }

  "Whose chats a Chats tab shows: a user, one of the five CRM lead kinds, or a WhatsApp lead."
  enum SocialChatSubject {
    USER
    VENUE_LEAD
    HOST_LEAD
    ECOMM_LEAD
    CREATOR_LEAD
    COMMUNITY_LEAD
    WA_LEAD
  }

  "What tied a chat to the person: the handle on their record, a phone or email they wrote in the chat, or the Marketing lead the chat was linked to."
  enum SocialChatMatchField {
    HANDLE
    PHONE
    EMAIL
    MARKETING_LEAD
  }

  type SocialChatAttachmentRule {
    kind: SocialChatAttachmentKind!
    "File extensions the network takes, without the dot."
    extensions: [String!]!
    max_bytes: Int!
  }

  type SocialChatAccount {
    id: ID!
    name: String!
    handle: String!
    avatar_url: String!
    status: SocialAccountStatus!
    "The messaging permission this connection lacks; null when it has it."
    missing_permission: String
    "Connected, not expired and allowed to message."
    ready: Boolean!
  }

  "One network's direct messages: whether its API has them, whether a connected account may use them, and what a chat there can carry."
  type SocialChatChannel {
    platform: SocialPlatform!
    "The network's API gives this integration direct messages at all."
    supported: Boolean!
    "Supported, and at least one connected account is ready: only then does its chat open."
    enabled: Boolean!
    accounts: [SocialChatAccount!]!
    "Chats with something unread."
    unread: Int!
    open: Int!
    "The longest message, in characters; 0 where there are no messages."
    max_length: Int!
    attachments: [SocialChatAttachmentRule!]!
    "A message we sent can be deleted on the network."
    can_delete: Boolean!
    "A message we sent can be edited on the network; no network's API allows it today."
    can_edit: Boolean!
    "Replies close a set time after the person last wrote (Meta's window)."
    windowed: Boolean!
  }

  "A link in a message we sent, and the tracked duncit.com link it went out as."
  type SocialChatLink {
    "The short link's id, as Short Links and External Links list it."
    id: ID!
    url: String!
    short_url: String!
    clicks: Int!
    last_clicked_at: String
  }

  type SocialChatLinkInsight {
    link: SocialChatLink!
    stats: ShortLinkStats!
  }

  type SocialChatLocation {
    latitude: Float!
    longitude: Float!
    label: String!
  }

  extend type SocialConversation {
    "0-100: how much the chat is worth acting on, read by the AI; null until it has been read."
    chat_score: Int
    chat_label: SocialChatLabel
    "Why, in one sentence."
    chat_score_reason: String!
    chat_scored_at: String
  }

  extend type SocialMessageAttachment {
    "The file's own name when we sent it; empty otherwise."
    name: String!
  }

  extend type SocialMessage {
    location: SocialChatLocation
    "The tracked links in it, with how often each was opened."
    links: [SocialChatLink!]!
    "When our copy was deleted on the network; the words are gone from here too."
    deleted_at: String
    can_delete: Boolean!
  }

  type SocialChatHotChat {
    conversation_id: ID!
    person: String!
    why: String!
  }

  "An AI review of the chats of a period, kept."
  type SocialChatSummary {
    id: ID!
    platform: SocialPlatform
    account_id: ID
    conversation_id: ID
    period: SocialChatPeriod!
    from: String!
    to: String!
    conversations: Int!
    messages: Int!
    overview: String!
    highlights: [String!]!
    questions: [String!]!
    complaints: [String!]!
    "The chats worth acting on now."
    hot_chats: [SocialChatHotChat!]!
    "What is still owed to someone."
    follow_ups: [String!]!
    "What to do tomorrow."
    tomorrow_plan: [String!]!
    created_by_name: String!
    created_at: String!
  }

  type SocialChatExport {
    filename: String!
    mime_type: String!
    content: String!
    conversations: Int!
    messages: Int!
    "More than 20,000 messages: the latest 20,000 are in the file."
    truncated: Boolean!
  }

  "One social chat of a lead or user, on their Chats tab."
  type SocialChatMatch {
    conversation_id: ID!
    platform: SocialPlatform!
    account_name: String!
    participant: SocialConversationParticipant!
    last_message_at: String
    last_message_text: String!
    status: SocialInboxStatus!
    chat_score: Int
    chat_label: SocialChatLabel
    chat_score_reason: String!
    matched_on: [SocialChatMatchField!]!
  }

  input SocialChatAttachmentInput {
    kind: SocialChatAttachmentKind!
    "The file's address in the Duncit media store (upload it first)."
    url: String!
    name: String
  }

  input SocialChatLocationInput {
    latitude: Float!
    longitude: Float!
    "A short name for the place."
    label: String
  }

  "Words, a file, a place, or any of them together; at least one."
  input SendSocialChatMessageInput {
    conversation_id: ID!
    "Links in it go out as tracked duncit.com links."
    text: String
    attachment: SocialChatAttachmentInput
    "Goes as a map link."
    location: SocialChatLocationInput
  }

  "Which chats and which days. Leave platform, account_id and conversation_id out for every chat."
  input SocialChatSummaryInput {
    platform: SocialPlatform
    account_id: ID
    conversation_id: ID
    period: SocialChatPeriod!
    "CUSTOM only: the first day, yyyy-MM-dd."
    from: String
    "CUSTOM only: the last day, yyyy-MM-dd."
    to: String
  }

  input SocialChatExportInput {
    platform: SocialPlatform
    account_id: ID
    conversation_id: ID
    period: SocialChatPeriod!
    "CUSTOM only: the first day, yyyy-MM-dd."
    from: String
    "CUSTOM only: the last day, yyyy-MM-dd."
    to: String
    format: SocialChatExportFormat!
  }

  extend type Query {
    "Every network's direct messages: supported or not, connected or not, and what a chat there can carry."
    socialChatChannels: [SocialChatChannel!]!
    "Who opened the links in one message: each tracked link with its clicks, countries, devices and platforms."
    socialChatLinkInsights(message_id: ID!): [SocialChatLinkInsight!]!
    "The AI reviews kept, newest first: one chat's when conversation_id is given, else a network's (at most 50)."
    socialChatSummaries(platform: SocialPlatform, conversation_id: ID, limit: Int): [SocialChatSummary!]!
    "The social chats of a lead or user: matched by handle, by a phone or email they wrote, or through their Marketing lead."
    socialChatHistory(subject: SocialChatSubject!, id: ID!): [SocialChatMatch!]!
    "The messages of one of those chats, oldest first (the latest 200)."
    socialChatHistoryThread(subject: SocialChatSubject!, id: ID!, conversation_id: ID!): [SocialMessage!]!
  }

  extend type Mutation {
    "Send words, a file or a place into a chat. Refused with BAD_USER_INPUT for a file the network does not take, WINDOW_CLOSED outside Meta's window, NOT_CONFIGURED without the messaging permission."
    sendSocialChatMessage(input: SendSocialChatMessageInput!): SocialConversationThread!
    "Delete a message we sent, on a network whose API allows it (X: the account's own copy). Refused with NOT_SUPPORTED elsewhere."
    deleteSocialMessage(id: ID!): SocialConversationThread!
    "Ask the AI to read a chat again and score it."
    scoreSocialConversation(id: ID!): SocialConversationThread!
    "Ask the AI to review the chats of a period. Refused with NOTHING_TO_REVIEW when there are no messages."
    createSocialChatSummary(input: SocialChatSummaryInput!): SocialChatSummary!
    "The chats of a period as a CSV, JSON or text file. Holds people's private messages: every export is logged. Refused with NOTHING_TO_EXPORT when there are no messages."
    exportSocialChats(input: SocialChatExportInput!): SocialChatExport!
  }
`;
