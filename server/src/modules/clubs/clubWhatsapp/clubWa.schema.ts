/**
 * Club WhatsApp automation: a club's groups, which happenings it announces,
 * how often it may speak, and the log of what went out. Event-driven: nothing
 * here sends on a timetable.
 */
export const clubWhatsappTypeDefs = /* GraphQL */ `
  enum ClubWhatsappTrigger {
    MEMBER_JOINED
    FREE_BOOKING_CONFIRMED
    PAID_BOOKING_CONFIRMED
    POD_PUBLISHED
    POD_SOLD_OUT
    ATTENDEE_BACKOUT
    REFUND_PROCESSED
    POD_CANCELLED
    POD_RESCHEDULED
    POD_REMINDER
  }

  "OPENWA posts into groups from a linked number. AISENSY sends approved templates to one person and cannot post into groups."
  enum WhatsappProvider {
    OPENWA
    AISENSY
  }

  "A WhatsApp group the club posts to, named by its JID and the account that reaches it."
  type ClubWhatsappDestination {
    id: ID!
    account_key: String!
    account_phone: String!
    session_id: String!
    group_jid: String!
    "Parent community JID; empty for a standalone group."
    community_jid: String!
    "Display name only: a group is never identified by it."
    group_name: String!
    primary: Boolean!
    enabled: Boolean!
    "Minutes events are gathered before one message: 1, 5, 10, 15 or 30."
    batch_minutes: Int!
    "Least minutes between two automated messages to this group."
    min_interval_minutes: Int!
  }

  type ClubWhatsappTriggerSetting {
    trigger: ClubWhatsappTrigger!
    enabled: Boolean!
  }

  type ClubWhatsappSettings {
    club_id: ID!
    enabled: Boolean!
    "The club's own emergency stop: events wait, nothing is sent."
    paused: Boolean!
    group_provider: WhatsappProvider!
    individual_provider: WhatsappProvider!
    destinations: [ClubWhatsappDestination!]!
    triggers: [ClubWhatsappTriggerSetting!]!
    "Uses {{club_name}}, {{pod_name}}, {{pod_date}}, {{start_time}}, {{end_time}}, {{total_spots}}, {{price_or_free}}, {{pod_url}}, {{venue_name}}, {{google_maps_url}}, {{host_lines}}, {{numbered_confirmed_attendee_list}}, {{confirmed_spots}}, {{remaining_spots}}."
    announcement_template: String!
    "Uses {{club_name}} and {{member_names}}."
    welcome_template: String!
    "When followers hear on WhatsApp that someone booked one of the club's pods: OFF, EVERY_JOIN or EVERY_N_JOINS. Sent on an approved AiSensy template, never to someone already in the pod."
    follower_update_mode: String!
    "With EVERY_N_JOINS: every how many bookings (2 to 100)."
    follower_update_every: Int!
    "When the club last wrote to every follower; it may again 24 hours later."
    last_follower_message_at: String
    updated_at: String
  }

  input ClubWhatsappFollowerMessageInput {
    "The club's update, 10 to 500 characters, one line (line breaks become spaces)."
    update: String!
    "An https link; the club's page when left out."
    link: String
  }

  type ClubWhatsappFollowerMessageResult {
    "Followers it goes to (each still needs their consent and the approved template)."
    followers: Int!
    next_allowed_at: String!
  }

  input ClubWhatsappDestinationInput {
    account_key: String!
    group_jid: String!
    primary: Boolean
    enabled: Boolean
    batch_minutes: Int
    min_interval_minutes: Int
  }

  input ClubWhatsappTriggerInput {
    trigger: ClubWhatsappTrigger!
    enabled: Boolean!
  }

  input ClubWhatsappSettingsInput {
    enabled: Boolean!
    paused: Boolean
    group_provider: WhatsappProvider
    individual_provider: WhatsappProvider
    destinations: [ClubWhatsappDestinationInput!]
    "Only the triggers listed change; on a first save the rest keep their defaults (joining triggers on, others off)."
    triggers: [ClubWhatsappTriggerInput!]
    announcement_template: String
    welcome_template: String
    "OFF, EVERY_JOIN or EVERY_N_JOINS. Left out, it stays as it was."
    follower_update_mode: String
    "2 to 100. Left out, it stays as it was."
    follower_update_every: Int
  }

  "A group a connected account is in."
  type ClubWhatsappGroupChoice {
    account_key: String!
    account_phone: String!
    group_jid: String!
    name: String!
    community_jid: String!
    community_name: String!
    members_count: Int!
    is_admin: Boolean!
    "False when only admins may post and the account is not one."
    can_post: Boolean!
  }

  type ClubWhatsappPreview {
    pod_id: ID
    "Null when the club has no upcoming pod to show."
    announcement: String
    banner_url: String!
    welcome: String!
  }

  "One WhatsApp message (or a decision not to send one), from the single communication log."
  type WhatsappCommunication {
    id: ID!
    provider: WhatsappProvider!
    account_phone: String!
    "INDIVIDUAL or GROUP."
    recipient_kind: String!
    destination: String!
    destination_name: String!
    club_id: ID
    pod_id: ID
    user_id: ID
    text: String!
    media_url: String!
    template_name: String!
    campaign_name: String!
    "MANUAL, AUTOMATION, BOT or MCP."
    source: String!
    trigger: String!
    initiated_by_name: String!
    provider_message_id: String!
    "QUEUED, BATCHED, SUPPRESSED, SENDING, SENT, DELIVERED, READ, FAILED or SKIPPED. A group message is never shown as delivered to a person."
    status: String!
    error: String!
    retries: Int!
    "How many happenings this one message answered."
    event_count: Int!
    estimated_cost: Float
    actual_cost: Float
    sent_at: String
    created_at: String!
  }

  type WhatsappCommunicationPage {
    rows: [WhatsappCommunication!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type ClubWhatsappFailedEvent {
    id: ID!
    trigger: ClubWhatsappTrigger!
    reason: String!
    created_at: String!
  }

  type ClubWhatsappDestinationStatus {
    destination_id: ID!
    group_name: String!
    "ACCOUNT_DISCONNECTED or ACCOUNT_REMOVED; null when the account can post."
    account_problem: String
    last_sent_at: String
    "When the minimum interval lets this group speak again; null when it may now."
    next_eligible_at: String
    last_error: String!
  }

  type ClubWhatsappAutomationStatus {
    global_paused: Boolean!
    "Happenings waiting for their batching window."
    pending: Int!
    "Happenings held back because the group already had the same message."
    suppressed: Int!
    failed: [ClubWhatsappFailedEvent!]!
    destinations: [ClubWhatsappDestinationStatus!]!
  }

  type ClubWhatsappGlobalStop {
    paused: Boolean!
    reason: String!
    updated_at: String
  }

  "One club's WhatsApp automation in the Agents console's list."
  type ClubWhatsappOverviewRow {
    club_id: ID!
    "The club's slug, for its public link."
    club_slug: String!
    club_name: String!
    enabled: Boolean!
    paused: Boolean!
    "Groups it posts to (switched on)."
    groups: Int!
    "Happenings waiting for their window."
    pending: Int!
    "Happenings that failed after every retry."
    failed: Int!
    "Happenings held back as a repeat."
    suppressed: Int!
    "Messages that left Duncit in the last 24 hours."
    sent_24h: Int!
    "Messages that failed in the last 24 hours."
    failed_24h: Int!
    last_sent_at: String
  }

  "Every club's WhatsApp automation at a glance."
  type ClubWhatsappOverview {
    global_paused: Boolean!
    global_reason: String!
    clubs_enabled: Int!
    clubs_paused: Int!
    groups: Int!
    pending: Int!
    failed: Int!
    suppressed: Int!
    sent_24h: Int!
    failed_24h: Int!
    "Clubs with failures first, then the most waiting."
    rows: [ClubWhatsappOverviewRow!]!
  }

  extend type Query {
    "A club's WhatsApp automation. Club admins of that club and club writers only."
    clubWhatsappSettings(club_id: ID!): ClubWhatsappSettings!
    "Groups each connected account is in, to map a club to. A club admin sees only the groups already mapped to their club; adding one is a club writer's. Names are for people; the JID is what is saved."
    clubWhatsappGroupChoices(club_id: ID!): [ClubWhatsappGroupChoice!]!
    "The announcement and welcome as they would be posted now, with real data (the next pod when none is named)."
    clubWhatsappPreview(club_id: ID!, pod_id: ID): ClubWhatsappPreview!
    "The club's WhatsApp messages, newest first."
    clubWhatsappCommunications(club_id: ID!, query: TableQueryInput): WhatsappCommunicationPage!
    "Pending and held-back happenings, failures, and when each group may speak next."
    clubWhatsappAutomationStatus(club_id: ID!): ClubWhatsappAutomationStatus!
    "The platform-wide stop for every club's automation."
    clubWhatsappGlobalStop: ClubWhatsappGlobalStop!
    "Every club's WhatsApp automation at a glance: the stop, totals and one row per club. Agents console (AGENTS_MANAGER), Communications managers and SUPER_ADMIN."
    clubWhatsappOverview: ClubWhatsappOverview!
  }

  extend type Mutation {
    "Save a club's WhatsApp automation. Each group is checked: the account must be in it and allowed to post."
    saveClubWhatsappSettings(club_id: ID!, input: ClubWhatsappSettingsInput!): ClubWhatsappSettings!
    "Post a message marked [Test] into one of the club's groups (the primary one when none is named)."
    sendClubWhatsappTest(club_id: ID!, destination_id: ID): WhatsappCommunication
    "Post a pod's announcement with its current confirmed list now. The same text twice in a row is refused."
    announcePodOnWhatsapp(club_id: ID!, pod_id: ID!, destination_id: ID): WhatsappCommunication
    "Write one update to every follower of the club on AiSensy's approved USER_CLUB_MESSAGE template. Once a day per club. The club's admins and club writers only."
    messageClubWhatsappFollowers(club_id: ID!, input: ClubWhatsappFollowerMessageInput!): ClubWhatsappFollowerMessageResult!
    "Put a failed happening back in line for the next window."
    retryClubWhatsappEvent(club_id: ID!, event_id: ID!): Boolean!
    "Stop or restart every club's automation. Events wait while it is stopped. SUPER_ADMIN only."
    setClubWhatsappGlobalStop(paused: Boolean!, reason: String): ClubWhatsappGlobalStop!
  }
`;
