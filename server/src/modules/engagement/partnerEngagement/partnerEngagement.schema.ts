/**
 * Engagement console (engagement.duncit.com): every onboarded host, venue,
 * club admin and Partner Brand with what they did, so the desk can call the
 * quiet ones and hand lists to Marketing. Dates are ISO text.
 */
export const partnerEngagementTypeDefs = /* GraphQL */ `
  "Which kind of onboarded partner an Engagement row is about."
  enum EngagementPartnerKind {
    HOST
    VENUE
    CLUB_ADMIN
    "A Partner Brand (partners-app ecomm-brand)."
    BRAND
  }

  "One onboarded partner and their engagement numbers, refreshed every 30 minutes."
  type EngagementPartner {
    id: ID!
    kind: EngagementPartnerKind!
    "The Host, Venue, Club Admin or Partner Brand record."
    ref_id: ID!
    ref_no: String!
    "The partner's own Duncit account, when one is linked."
    user_id: ID
    name: String!
    phone: String!
    email: String!
    city: String!
    is_active: Boolean!
    onboarded_at: String
    "Pods hosted (host), held at the venue (venue) or run in their clubs (club admin); cancelled and test pods left out."
    pods_total: Int!
    "Pods settled after they happened (completed)."
    pods_conducted: Int!
    pods_upcoming: Int!
    pods_last_30d: Int!
    "When their last pod took place."
    last_pod_at: String
    next_pod_at: String
    "Club admin: how many clubs they run."
    clubs_count: Int!
    "Partner Brand: units sold, cancelled, failed and returned-to-origin orders left out."
    units_sold: Int!
    orders_count: Int!
    revenue: Float!
    last_sale_at: String
    "When their account was last used (any app or portal)."
    last_seen_at: String
    "Where they have used Duncit: ANDROID, IOS, WEB."
    platforms: [String!]!
    "Clickstream events in the last 30 days."
    events_30d: Int!
    sessions_30d: Int!
    last_event_at: String
    "App errors logged for them in the last 30 days."
    errors_30d: Int!
    open_tickets: Int!
    tickets_total: Int!
    "Problem reports they sent from the status page."
    reports_total: Int!
    calls_count: Int!
    last_contacted_at: String
    "The latest of account activity, a clickstream event, a pod held and a sale."
    last_activity_at: String
    "No activity within the Settings window (Engagement > Settings)."
    inactive: Boolean!
    refreshed_at: String
  }

  type EngagementPartnersPage {
    rows: [EngagementPartner!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One kind's totals on the dashboard (kind ALL for every partner)."
  type EngagementKindStats {
    kind: String!
    partners: Int!
    inactive: Int!
    pods_total: Int!
    pods_conducted: Int!
    pods_last_30d: Int!
    units_sold: Int!
    revenue: Float!
    open_tickets: Int!
    never_contacted: Int!
  }

  type EngagementDashboard {
    kinds: [EngagementKindStats!]!
    total: EngagementKindStats!
    inactive_after_days: Int!
    "When the numbers were last refreshed."
    refreshed_at: String
  }

  type EngagementPod {
    id: ID!
    title: String!
    starts_at: String
    completed_at: String
    attendees: Int!
  }

  type EngagementPodMonth {
    "YYYY-MM"
    month: String!
    total: Int!
    conducted: Int!
  }

  type EngagementProduct {
    id: ID!
    name: String!
    units: Int!
    revenue: Float!
  }

  type EngagementPartnerPods {
    "The latest 50 pods."
    pods: [EngagementPod!]!
    "The last 12 months, oldest first."
    months: [EngagementPodMonth!]!
    "Partner Brand: its 10 best-selling products."
    products: [EngagementProduct!]!
  }

  type EngagementEvent {
    id: ID!
    type: String!
    name: String!
    screen: String!
    platform: String!
    at: String
  }

  type EngagementSession {
    id: ID!
    started_at: String
    ended_at: String
    events: Int!
    clicks: Int!
    errors: Int!
    platform: String!
  }

  type EngagementDay {
    "YYYY-MM-DD"
    date: String!
    events: Int!
  }

  type EngagementScreen {
    screen: String!
    views: Int!
  }

  type EngagementPartnerActivity {
    "The latest 50 clickstream events."
    events: [EngagementEvent!]!
    "The latest 20 sessions."
    sessions: [EngagementSession!]!
    "Events per day over the last 30 days."
    days: [EngagementDay!]!
    "The 10 screens they used most in the last 30 days."
    top_screens: [EngagementScreen!]!
  }

  type EngagementLog {
    id: ID!
    level: String!
    page: String!
    component: String!
    platform: String!
    "The error message, with emails, phones and secrets masked."
    message: String!
    at: String
  }

  type EngagementTicket {
    id: ID!
    subject: String!
    status: String!
    priority: String!
    category: String!
    created_at: String
    last_message_at: String
  }

  type EngagementReport {
    id: ID!
    impact: String!
    status: String!
    message: String!
    page_url: String!
    created_at: String
  }

  type EngagementPartnerIssues {
    "The latest 50 app errors and warnings."
    logs: [EngagementLog!]!
    tickets: [EngagementTicket!]!
    reports: [EngagementReport!]!
  }

  "A call or email logged with a partner."
  type EngagementCall {
    id: ID!
    type: String!
    "How it went (CONNECTED, NO_ANSWER, ...) or where a recorded call stands."
    status: String!
    target: String!
    notes: String!
    duration_seconds: Int!
    recording_url: String!
    created_at: String
    "Who logged it."
    by: String!
  }

  type EngagementSettings {
    "A partner with no activity for this many days is inactive."
    inactive_after_days: Int!
    "Whether an inactive partner's row is shown in red."
    highlight_inactive: Boolean!
    updated_at: String
  }

  input EngagementSettingsInput {
    "1 to 365."
    inactive_after_days: Int
    highlight_inactive: Boolean
  }

  input LogEngagementCallInput {
    partner_id: ID!
    "CONNECTED, NO_ANSWER, BUSY, CALL_BACK, NOT_INTERESTED or WRONG_NUMBER."
    outcome: String!
    "0 to 600."
    minutes: Int
    "At most 1000 characters."
    notes: String
  }

  input EngagementAudienceInput {
    "At most 120 characters."
    name: String!
    "At most 500 characters."
    description: String
    "1 to 1000 Engagement rows; partners with no linked account are skipped."
    partner_ids: [ID!]!
  }

  type EngagementAudienceResult {
    "The Marketing audience list."
    list_id: ID!
    name: String!
    "People added."
    added: Int!
    "Partners left out: no linked account, or the account was closed."
    skipped: Int!
  }

  extend type Query {
    "Engagement console: every onboarded partner (DUNCIT TABLE CONTRACT v1). inactive_only keeps the ones with no activity in the Settings window."
    engagementPartnersTable(query: TableQueryInput, inactive_only: Boolean): EngagementPartnersPage!
    "Engagement console: totals per partner kind."
    engagementDashboard: EngagementDashboard!
    "Engagement console: one partner's row."
    engagementPartner(id: ID!): EngagementPartner!
    "Engagement console: one partner's pods (or a brand's products)."
    engagementPartnerPods(id: ID!): EngagementPartnerPods!
    "Engagement console: one partner's clickstream."
    engagementPartnerActivity(id: ID!): EngagementPartnerActivity!
    "Engagement console: one partner's app errors, support tickets and problem reports."
    engagementPartnerIssues(id: ID!): EngagementPartnerIssues!
    "Engagement console: calls and emails logged with one partner."
    engagementPartnerCalls(id: ID!): [EngagementCall!]!
    "Engagement console: when a partner counts as inactive."
    engagementSettings: EngagementSettings!
  }

  extend type Mutation {
    "Engagement console: log a call made to a partner, with how it went."
    logEngagementCall(input: LogEngagementCallInput!): UserContactAction!
    "Engagement console: a recorded call through Duncit's line to the partner's own number."
    startEngagementCall(partner_id: ID!, notes: String): UserContactAction!
    "Engagement console: make a fixed Marketing audience of the selected partners' accounts."
    createEngagementAudience(input: EngagementAudienceInput!): EngagementAudienceResult!
    "Engagement console: re-read every partner's numbers now. Returns how many rows were written."
    refreshEngagementPartners: Int!
    "Engagement console: change when a partner counts as inactive."
    updateEngagementSettings(input: EngagementSettingsInput!): EngagementSettings!
  }
`;
