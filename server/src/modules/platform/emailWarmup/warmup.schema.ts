export const emailWarmupTypeDefs = /* GraphQL */ `
  """
  One address in the Email Warm-up pool (Communications › Email › Warm-up).
  GMAIL: a company Google Workspace mailbox connected with Google; it sends
  and receives. SMTP: a Tech portal email sender; it only sends.
  """
  type WarmupMailbox {
    id: ID!
    email: String!
    "GMAIL or SMTP."
    kind: String!
    "Warm-up on or off for this address."
    enabled: Boolean!
    "WARMING, READY, NEEDS_RECOVERY, PAUSED or ERROR."
    status: String!
    "Share of its warm-up mail (last 7 days) that did not land in Spam; null until enough mail was checked."
    health: Int
    started_at: String!
    "Day of warm-up, 1 on the day it was first switched on; 0 before."
    day: Int!
    "How many new warm-up mails it sends today."
    today_quota: Int!
    "Its own daily cap; null means the settings'."
    max_per_day: Int
    "Its own reply rate in %; null means the settings'."
    reply_rate: Int
    scopes: [String!]!
    "Why it stopped (a refused Google grant, an automatic pause); empty while it works."
    last_error: String!
    last_error_at: String!
    created_at: String!
    sent_7d: Int!
    inbox_7d: Int!
    spam_7d: Int!
    replies_7d: Int!
  }

  type WarmupMailboxTablePage {
    rows: [WarmupMailbox!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One warm-up mail (a new one or a reply) and what became of it."
  type WarmupMessage {
    id: ID!
    "SEND or REPLY."
    kind: String!
    from_email: String!
    to_email: String!
    subject: String!
    "SENT, FAILED or SKIPPED."
    status: String!
    "Why, whenever the status is not SENT."
    error: String!
    "PENDING, INBOX, SPAM, PROMOTIONS, OTHER_TAB or NOT_FOUND."
    placement: String!
    opened: Boolean!
    "It was in Spam and was moved out."
    rescued: Boolean!
    important: Boolean!
    replied: Boolean!
    sent_at: String!
    checked_at: String!
  }

  type WarmupMessageTablePage {
    rows: [WarmupMessage!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "The warm-up schedule and behaviour every mailbox follows unless it has its own caps."
  type WarmupSettings {
    start_per_day: Int!
    ramp_per_day: Int!
    max_per_day: Int!
    reply_rate: Int!
    weekdays_only: Boolean!
    window_start: String!
    window_end: String!
    timezone: String!
    "The random code in every warm-up mail; the pool finds its mail by it."
    tag: String!
    label_name: String!
    languages: [String!]!
    pause_failure_rate: Int!
    updated_at: String!
  }

  input WarmupSettingsInput {
    start_per_day: Int!
    ramp_per_day: Int!
    max_per_day: Int!
    reply_rate: Int!
    weekdays_only: Boolean!
    window_start: String!
    window_end: String!
    timezone: String!
    label_name: String!
    languages: [String!]!
    pause_failure_rate: Int!
  }

  input WarmupMailboxCapsInput {
    max_per_day: Int
    reply_rate: Int
  }

  "A Tech portal email sender that can join the pool."
  type WarmupSmtpSender {
    id: ID!
    name: String!
    from_address: String!
  }

  type WarmupWeek {
    sent: Int!
    replies: Int!
    failed: Int!
    skipped: Int!
    inbox: Int!
    promotions: Int!
    other_tab: Int!
    spam: Int!
    not_found: Int!
    pending: Int!
  }

  type WarmupDailyPoint {
    date: String!
    sent: Int!
    inbox: Int!
    spam: Int!
    replies: Int!
  }

  "SPF, DKIM, DMARC, MX and blocklists of one sending domain."
  type WarmupDomainHealth {
    domain: String!
    "Out of 100."
    score: Int!
    spf: String!
    dmarc: String!
    dkim_selectors: [String!]!
    mx: [String!]!
    blacklisted_on: [String!]!
    "Lists that refused to answer: not a listing."
    unchecked_lists: [String!]!
    checked_at: String!
  }

  type WarmupDashboard {
    max_mailboxes: Int!
    mailboxes: Int!
    gmail: Int!
    smtp: Int!
    warming: Int!
    ready: Int!
    needs_recovery: Int!
    paused: Int!
    errors: Int!
    average_health: Int
    "The last 7 days."
    week: WarmupWeek!
    daily: [WarmupDailyPoint!]!
    domains: [WarmupDomainHealth!]!
  }

  type WarmupOAuthSetup {
    configured: Boolean!
    "The redirect URI the Google OAuth client must list."
    redirect_uri: String!
  }

  extend type Query {
    "Email warm-up dashboard: pool counts, the last 7 days of placement and outcomes, mail per day for the chart (days, default 14, at most 90) and each sending domain's health."
    emailWarmupDashboard(days: Int): WarmupDashboard!
    "The warm-up mailboxes (Gmail pool and SMTP senders) as a table page: status, health, day, today's quota and the last 7 days' counts."
    emailWarmupMailboxesTable(query: TableQueryInput): WarmupMailboxTablePage!
    "The warm-up logs as a table page: every mail and reply sent, where it landed, and why any did not go."
    emailWarmupMessagesTable(query: TableQueryInput): WarmupMessageTablePage!
    "The warm-up schedule and limits: daily start, ramp and cap, reply rate, sending window and timezone, languages, Gmail label and auto-pause rate."
    emailWarmupSettings: WarmupSettings!
    "The Tech portal SMTP senders that can be added to the warm-up, with whether each is already in it."
    emailWarmupSmtpSenders: [WarmupSmtpSender!]!
    "Whether the Google OAuth client warm-up connects with is set up, and the redirect URI it must list."
    emailWarmupOAuthSetup: WarmupOAuthSetup!
  }

  extend type Mutation {
    "Google's consent screen for a pool mailbox; open it in the browser."
    emailWarmupConnectUrl(login_hint: String): String!
    "Add a Tech portal SMTP sender to the warm-up; it starts paused. Refused when its address is already a pool mailbox or the pool has 100 mailboxes."
    emailWarmupAddSmtpSender(provider_id: ID!): WarmupMailbox!
    "Start or pause warm-up for one mailbox. A mailbox whose Google grant failed must be reconnected before it can start."
    emailWarmupSetEnabled(id: ID!, enabled: Boolean!): WarmupMailbox!
    "Set one mailbox's own daily cap and reply rate; null for either uses the settings' value."
    emailWarmupUpdateCaps(id: ID!, input: WarmupMailboxCapsInput!): WarmupMailbox!
    "Remove a mailbox and its warm-up history; a Gmail mailbox's Google grant is withdrawn."
    emailWarmupRemoveMailbox(id: ID!): Boolean!
    "Save the warm-up schedule and limits for every mailbox; each value is checked against its allowed range."
    emailWarmupUpdateSettings(input: WarmupSettingsInput!): WarmupSettings!
    "A new tag for new mail; mail already sent keeps its own."
    emailWarmupRegenerateTag: WarmupSettings!
    "Check a sending domain's DNS and blocklists now."
    emailWarmupCheckDomain(domain: String!): WarmupDomainHealth!
    "Run the warm-up engine once now (send what is due, check the inboxes, refresh health)."
    emailWarmupRunNow: Int!
  }
`;
