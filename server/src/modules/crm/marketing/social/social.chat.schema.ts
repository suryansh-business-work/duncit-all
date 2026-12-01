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

  "A lead a chat can be mapped to: one of the five CRM lead kinds, or a WhatsApp lead."
  enum SocialChatLeadType {
    VENUE_LEAD
    HOST_LEAD
    ECOMM_LEAD
    CREATOR_LEAD
    COMMUNITY_LEAD
    WA_LEAD
  }

  "What became of the person's profile on the lead: put there, there already, the network gave no username, a WhatsApp lead keeps none, or the lead has as many links as it can."
  enum SocialChatProfileOutcome {
    ADDED
    ALREADY_THERE
    NO_PROFILE
    NOT_KEPT
    FULL
  }

  "How the person feels."
  enum SocialChatMood {
    POSITIVE
    NEUTRAL
    NEGATIVE
    MIXED
  }

  "Which way the feeling is going."
  enum SocialChatTrend {
    UP
    STEADY
    DOWN
  }

  enum SocialChatEmotion {
    HAPPY
    EXCITED
    CURIOUS
    GRATEFUL
    CALM
    CONFUSED
    WORRIED
    DISAPPOINTED
    FRUSTRATED
    ANGRY
  }

  "Why the AI stopped answering a chat until a person looks: they asked for a person, they tried to change its rules, the matter is sensitive, the facts do not answer it, its draft broke a rule, it answered as often as it may, or it could not answer."
  enum SocialAiPause {
    HUMAN_ASKED
    INJECTION
    SENSITIVE
    UNSURE
    UNSAFE_REPLY
    LIMIT
    FAILED
  }

  enum SocialAiReplyTone {
    FRIENDLY
    PROFESSIONAL
    PLAYFUL
    CONCISE
  }

  "When the AI answers: at any hour, only between two times of day, or only outside them."
  enum SocialAiReplySchedule {
    ALWAYS
    BETWEEN
    OUTSIDE
  }

  "A lead offered for a chat. matched_on says how it already is this person; empty for one found by searching."
  type SocialChatLeadOption {
    type: SocialChatLeadType!
    lead_id: ID!
    name: String!
    "Where they are, or the end of a WhatsApp lead's number."
    detail: String!
    matched_on: [SocialChatMatchField!]!
  }

  "The lead a chat's person is. Without a CRM seat only the kind of lead is shown: lead_id and url are null, name and image_url are empty."
  type SocialChatMappedLead {
    type: SocialChatLeadType!
    lead_id: ID
    name: String!
    image_url: String!
    "The lead's page in the CRM portal."
    url: String
    "Matched on the handle, phone or email, not by a person."
    auto: Boolean!
    "Who mapped it; empty when it was matched by itself."
    by_name: String!
    at: String
  }

  "Where a chat's person is in the Marketing lead pipeline, and the CRM record they became."
  type SocialChatPipelineLead {
    id: ID!
    name: String!
    pipeline: MarketingLeadPipeline!
    stage: MarketingLeadStage!
    source: MarketingLeadSource!
    created_at: String
    "The CRM record it became; null while it is in Marketing's pipeline only."
    crm_type: CrmEntityType
    crm_id: ID
    "That record's page in the CRM portal."
    crm_url: String
  }

  "Whether the AI answers a chat by itself."
  type SocialChatAiReply {
    "On in this chat, or on for every chat and not switched off in this one."
    enabled: Boolean!
    "What a marketer chose for this chat; null goes by Direct Messages > Automation."
    options: SocialReplyOptions
    "Who switched it last, and when."
    by_name: String!
    at: String
    "Stopped until a person looks; switching it on again takes it off pause."
    paused: Boolean!
    paused_at: String
    pause_reason: SocialAiPause
    "An answer is on its way."
    waiting: Boolean!
  }

  type SocialChatSentimentPoint {
    score: Int!
    at: String
  }

  "How the person in a chat feels, read by the AI."
  type SocialChatSentiment {
    "0 very unhappy, 50 neutral, 100 very happy."
    score: Int!
    mood: SocialChatMood!
    trend: SocialChatTrend!
    "How soon somebody should look."
    urgency: SocialSeverity!
    "At most three."
    emotions: [SocialChatEmotion!]!
    "Why, in one sentence."
    reason: String!
    "What to do or say next."
    advice: [String!]!
    read_at: String
    "The scores so far, oldest first, this one last (at most 20)."
    history: [SocialChatSentimentPoint!]!
  }

  "Direct Messages > Automation. Meta's window, a person's opt-out, what the AI may know and the checks on what it writes are not settings."
  type SocialDmAutomation {
    "The master switch of every chat's auto-reply."
    ai_reply_enabled: Boolean!
    "Every chat is answered, but for those a person switched off."
    ai_reply_all_chats: Boolean!
    "A new chat starts with the AI answering it."
    ai_reply_new_chats: Boolean!
    "Each answer waits in Approvals instead of going out at once."
    ai_reply_approval: Boolean!
    "Seconds it waits after the person's last message (5-600)."
    ai_reply_delay_seconds: Int!
    ai_reply_schedule: SocialAiReplySchedule!
    "HH:mm in the admin's time zone; read unless the schedule is ALWAYS."
    ai_reply_from: String!
    ai_reply_to: String!
    "The most answers one chat gets in 24 hours (1-100)."
    ai_reply_chat_cap: Int!
    "The most answers one account sends in 24 hours (1-1000)."
    ai_reply_account_cap: Int!
    ai_reply_tone: SocialAiReplyTone!
    "What a chat is answered by when its own switch chose nothing."
    ai_reply_basis: SocialReplyBasis!
    "What the team asks for; empty when chats are answered by their history."
    ai_reply_prompt: String!
    ai_reply_language: SocialReplyLanguage!
    "Facts the team lets the AI tell anyone (up to 4000 characters)."
    ai_reply_knowledge: String!
    "Said once, in its first answer in a chat (up to 200 characters); empty says nothing."
    ai_reply_disclosure: String!
    "A message that holds one of these goes to a person."
    ai_reply_handoff_keywords: [String!]!
    "What the person is told then (up to 500 characters); empty says nothing."
    ai_reply_handoff_message: String!
    "One follow-up when the person went quiet, inside Meta's 24 hours."
    follow_up_enabled: Boolean!
    "Hours of quiet before it (1-20)."
    follow_up_hours: Int!
    "The AI reads how the person feels after each new message."
    auto_sentiment: Boolean!
    "A chat whose handle, phone or email is on exactly one lead is mapped to it."
    auto_map_leads: Boolean!
    "A chat the AI calls a hot lead is put in the lead pipeline."
    auto_lead_from_hot: Boolean!
    "Answered chats with nothing new for this many days are marked done (0-90; 0 never)."
    auto_close_days: Int!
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

  "One click on a tracked link of a message: who, when, how often they opened it, from where and on what."
  type SocialChatLinkClick {
    id: ID!
    click_id: String!
    clicked_at: String!
    "The Duncit member who opened it, when they were signed in and allowed tracking; else null. Never guess a name."
    visitor_name: String
    "Which visitor of this link, numbered in the order they first opened it; null when they did not allow tracking."
    visitor_no: Int
    "How many times this visitor opened the link in all; null when they did not allow tracking."
    visitor_clicks: Int
    platform: String!
    referrer_host: String
    device_type: String!
    os: String!
    browser: String!
    country: String
    region: String
    city: String
    "GPC, DNT or NO_CONSENT when the visitor was recorded without anything identifying, else null."
    consent_signal: String
  }

  type SocialChatLinkClickTablePage {
    rows: [SocialChatLinkClick!]!
    total: Int!
    page: Int!
    page_size: Int!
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
    "The CRM or WhatsApp lead this person is; null when the chat is mapped to none."
    mapped_lead: SocialChatMappedLead
    "Where they are in the Marketing lead pipeline; null when they are not in it."
    pipeline_lead: SocialChatPipelineLead
    ai_reply: SocialChatAiReply!
    "Null until the AI has read it."
    sentiment: SocialChatSentiment
  }

  extend type SocialConversationThread {
    "Answers the AI gave (or left for approval) here in the last 24 hours."
    ai_replies_today: Int!
  }

  extend type SocialConversationParticipant {
    "The person's own page on the network; empty where it gave no username."
    profile_url: String!
  }

  type SocialChatMapResult {
    thread: SocialConversationThread!
    "What became of the person's profile on the lead; null when it was not asked for."
    social: SocialChatProfileOutcome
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
    "The team (or the matching) mapped the chat to this lead."
    mapped: Boolean!
  }

  input MapSocialConversationInput {
    conversation_id: ID!
    type: SocialChatLeadType!
    "A lead of that kind: a lead_id of socialChatLeadOptions."
    lead_id: ID!
    "Put the person's profile on the lead too (default true). Nothing on the lead is overwritten."
    update_social: Boolean
  }

  input SocialDmAutomationInput {
    ai_reply_enabled: Boolean!
    ai_reply_all_chats: Boolean!
    ai_reply_new_chats: Boolean!
    ai_reply_approval: Boolean!
    ai_reply_delay_seconds: Int!
    ai_reply_schedule: SocialAiReplySchedule!
    ai_reply_from: String!
    ai_reply_to: String!
    ai_reply_chat_cap: Int!
    ai_reply_account_cap: Int!
    ai_reply_tone: SocialAiReplyTone!
    ai_reply_basis: SocialReplyBasis!
    "PROMPT only, 3 to 1,000 characters; checked like a chat's own prompt."
    ai_reply_prompt: String!
    ai_reply_language: SocialReplyLanguage!
    ai_reply_knowledge: String!
    ai_reply_disclosure: String!
    ai_reply_handoff_keywords: [String!]!
    ai_reply_handoff_message: String!
    follow_up_enabled: Boolean!
    follow_up_hours: Int!
    auto_sentiment: Boolean!
    auto_map_leads: Boolean!
    auto_lead_from_hot: Boolean!
    auto_close_days: Int!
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
    "Words with something left to fill in ([event date], {name}, ____) are refused with BAD_USER_INPUT, reason PLACEHOLDERS. true sends them as written: only when the sender says the brackets are meant."
    allow_placeholders: Boolean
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
    "Every click on one tracked link of a message, newest first: who opened it, when and how many times. link_id is a link id of socialChatLinkInsights; refused with NOT_FOUND when the message does not carry it."
    socialChatLinkClicks(message_id: ID!, link_id: ID!, query: TableQueryInput): SocialChatLinkClickTablePage!
    "The AI reviews kept, newest first: one chat's when conversation_id is given, else a network's (at most 50)."
    socialChatSummaries(platform: SocialPlatform, conversation_id: ID, limit: Int): [SocialChatSummary!]!
    "The social chats of a lead or user: matched by handle, by a phone or email they wrote, or through their Marketing lead."
    socialChatHistory(subject: SocialChatSubject!, id: ID!): [SocialChatMatch!]!
    "The messages of one of those chats, oldest first (the latest 200)."
    socialChatHistoryThread(subject: SocialChatSubject!, id: ID!, conversation_id: ID!): [SocialMessage!]!
    "Leads a chat can be mapped to (at most 20): those that already are this person first, then what was searched for, or the newest. Leave type out for every kind."
    socialChatLeadOptions(conversation_id: ID!, type: SocialChatLeadType, search: String): [SocialChatLeadOption!]!
    socialDmAutomation: SocialDmAutomation!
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
    "Map a chat to the lead its person is, and put their profile on the lead. Replaces an earlier mapping. Refused with NOT_FOUND for a lead that does not exist."
    mapSocialConversation(input: MapSocialConversationInput!): SocialChatMapResult!
    "Take the mapping off; it is not matched by itself again. The lead keeps the profile."
    unmapSocialConversation(id: ID!): SocialConversationThread!
    "Read the person's photo and name from the network again. Refused with LOOKUP_FAILED when it does not give them."
    refreshSocialParticipant(id: ID!): SocialConversationThread!
    "Ask the AI how the person feels, now."
    analyseSocialConversation(id: ID!): SocialConversationThread!
    "Let the AI answer this chat by itself, or stop it. On writes to a real person without anyone pressing Send, from public facts only; it takes the chat off pause. options say what it goes by (the chat or a prompt) and its language; left out, what was chosen before stays. Refused with BAD_USER_INPUT while it is off for every chat."
    setSocialAutoReply(id: ID!, enabled: Boolean!, options: SocialReplyOptionsInput): SocialConversationThread!
    "Change Direct Messages > Automation. Every field is checked; refused with BAD_USER_INPUT naming the one that is wrong."
    updateSocialDmAutomation(input: SocialDmAutomationInput!): SocialDmAutomation!
    "The chats of a period as a CSV, JSON or text file. Holds people's private messages: every export is logged. Refused with NOTHING_TO_EXPORT when there are no messages."
    exportSocialChats(input: SocialChatExportInput!): SocialChatExport!
  }
`;
