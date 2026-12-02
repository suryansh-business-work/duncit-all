/**
 * WhatsApp activity across every provider and log: how much went out, through
 * which provider and channel, what failed and why, what each group had done to
 * it. Read in Communications › WhatsApp › Activity.
 */
export const waActivityTypeDefs = /* GraphQL */ `
  "Counts for one slice. Delivered and read are also counted in sent, and only where the provider reported them."
  type WhatsappTally {
    total: Int!
    sent: Int!
    delivered: Int!
    read: Int!
    failed: Int!
    "Held back or skipped on purpose: opted out, repeat, outside sending hours."
    skipped: Int!
    pending: Int!
  }

  type WhatsappTotals {
    total: Int!
    sent: Int!
    delivered: Int!
    read: Int!
    failed: Int!
    skipped: Int!
    pending: Int!
    "Rupees AiSensy billed, where known. OpenWA has no per-message price."
    cost: Float!
  }

  type WhatsappProviderTally {
    provider: WhatsappProvider!
    total: Int!
    sent: Int!
    delivered: Int!
    read: Int!
    failed: Int!
    skipped: Int!
    pending: Int!
    cost: Float!
  }

  "CLUB_AUTOMATION, CRM_GROUP, CRM_CHAT, CRM_BROADCAST, TEST (OpenWA); AISENSY_SCENARIO, AISENSY_CAMPAIGN (AiSensy)."
  type WhatsappChannelTally {
    provider: WhatsappProvider!
    channel: String!
    total: Int!
    sent: Int!
    delivered: Int!
    read: Int!
    failed: Int!
    skipped: Int!
    pending: Int!
    cost: Float!
  }

  type WhatsappRecipientTally {
    "INDIVIDUAL or GROUP."
    recipient_kind: String!
    total: Int!
    sent: Int!
    delivered: Int!
    read: Int!
    failed: Int!
    skipped: Int!
    pending: Int!
  }

  type WhatsappDay {
    "YYYY-MM-DD in the admin's time zone."
    day: String!
    openwa: Int!
    aisensy: Int!
  }

  type WhatsappFailureReason {
    reason: String!
    provider: WhatsappProvider!
    count: Int!
  }

  type WhatsappGroupActionCount {
    "CREATED, MEMBERS_ADDED, MEMBERS_REMOVED, ADMINS_PROMOTED, ADMINS_DEMOTED, RENAMED, DESCRIBED, PICTURE_SET, INVITE_RESET."
    action: String!
    count: Int!
    failed: Int!
    "People the actions named (added, removed, made admin)."
    people: Int!
  }

  type WhatsappTopGroup {
    group_jid: String!
    group_name: String!
    messages: Int!
    failed: Int!
  }

  type WhatsappTopSender {
    name: String!
    messages: Int!
  }

  type WhatsappActivity {
    from: String!
    to: String!
    totals: WhatsappTotals!
    by_provider: [WhatsappProviderTally!]!
    by_channel: [WhatsappChannelTally!]!
    by_recipient: [WhatsappRecipientTally!]!
    daily: [WhatsappDay!]!
    top_failures: [WhatsappFailureReason!]!
    group_actions: [WhatsappGroupActionCount!]!
    top_groups: [WhatsappTopGroup!]!
    top_senders: [WhatsappTopSender!]!
  }

  "One change made to a WhatsApp group from Duncit."
  type WhatsappGroupActionRow {
    id: ID!
    action: String!
    provider: WhatsappProvider!
    account_phone: String!
    group_jid: String!
    group_name: String!
    people_count: Int!
    "MANUAL, AUTOMATION, BOT or MCP."
    source: String!
    initiated_by_name: String!
    ok: Boolean!
    error: String!
    created_at: String!
  }

  type WhatsappGroupActionPage {
    rows: [WhatsappGroupActionRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    "WhatsApp activity in a window (the last 30 days when none is given, a year at most), across OpenWA and AiSensy and every log."
    whatsappActivity(from: String, to: String): WhatsappActivity!
    "Every message in the WhatsApp communication log (clubs, CRM groups, MCP, tests), newest first."
    whatsappCommunicationsTable(query: TableQueryInput): WhatsappCommunicationPage!
    "Every change made to a WhatsApp group from Duncit, newest first."
    whatsappGroupActionsTable(query: TableQueryInput): WhatsappGroupActionPage!
  }
`;
