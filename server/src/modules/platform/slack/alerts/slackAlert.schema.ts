import gql from 'graphql-tag';

export const slackAlertTypeDefs = gql`
  "The console a Slack alert belongs to."
  enum SlackAlertPortal {
    SUPPORT
    FINANCE
    ONBOARDING
    VENUES
  }

  """
  An event a console can announce on Slack. Support: SOS alerts, callback
  requests, tickets, Chat with Us, FAQ submissions and reported problems.
  Finance: withdrawals, failed payouts and transfers, reversed payouts, payment
  releases, payroll, stuck or refused refunds, payment claims, failed bookings,
  backout refunds and expense claims. Onboarding: external (duncit.com) and
  internal (apps and CRM leads) survey responses. Venues: plan purchase
  requests from duncit.com.
  """
  enum SlackAlertEvent {
    SUPPORT_SOS
    SUPPORT_CALLBACK
    SUPPORT_TICKET
    SUPPORT_CHAT
    SUPPORT_FAQ_SUBMISSION
    SUPPORT_REPORTED_PROBLEM
    FINANCE_WITHDRAWAL_REQUESTED
    FINANCE_WITHDRAWAL_FAILED
    FINANCE_SEND_MONEY_FAILED
    FINANCE_PAYOUT_REVERSED
    FINANCE_PAYMENT_RELEASE_SUBMITTED
    FINANCE_PAYROLL_APPROVED
    FINANCE_PAYROLL_PAYOUT_FAILED
    FINANCE_REFUND_STUCK
    FINANCE_REFUND_REFUSED
    FINANCE_PAYMENT_CLAIM
    FINANCE_BOOKING_FAILED
    FINANCE_BACKOUT_REFUND_DUE
    FINANCE_EXPENSE_CLAIM
    ONBOARDING_EXTERNAL_SURVEY_RESPONSE
    ONBOARDING_INTERNAL_SURVEY_RESPONSE
    VENUES_PLAN_REQUEST
  }

  enum SlackAlertStatus {
    SENT
    FAILED
  }

  "Where one event is announced. An empty channel_id means it is not announced."
  type SlackAlertRoute {
    event: SlackAlertEvent!
    channel_id: String!
    "The channel's name, kept even when the bot can no longer see it."
    channel_name: String!
    updated_at: String
  }

  "A console's Slack alerts, with the channels the bot can see to pick from."
  type SlackAlertSettings {
    portal: SlackAlertPortal!
    slack_configured: Boolean!
    "Why the channel list could not be read, when it could not. Empty otherwise."
    error: String!
    channels: [SlackChannel!]!
    routes: [SlackAlertRoute!]!
  }

  input SlackAlertRouteInput {
    event: SlackAlertEvent!
    "A channel the Duncit bot can see (e.g. C0123ABCD). Empty turns this event's alert off."
    channel_id: String
  }

  "One Slack alert that was posted, or tried and failed."
  type SlackAlertLog {
    id: ID!
    event: SlackAlertEvent!
    portal: SlackAlertPortal!
    status: SlackAlertStatus!
    channel_id: String!
    channel_name: String!
    ts: String!
    "The post's own Slack link. Empty when it failed."
    permalink: String!
    error: String!
    entity_id: String!
    "The record's reference, e.g. ST-4F2A19 or wd_... — what staff search by."
    reference: String!
    title: String!
    summary: String!
    "The Support or Finance portal page the post's button opens."
    link_url: String!
    created_at: String!
  }

  type SlackAlertLogPage {
    rows: [SlackAlertLog!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type SlackAlertLogSummary {
    total: Int!
    sent: Int!
    failed: Int!
    support: Int!
    finance: Int!
    onboarding: Int!
    venues: Int!
  }

  extend type Query {
    "One console's Slack alerts and the channels to pick from. Support staff for SUPPORT, Finance staff for FINANCE, the Venues team for VENUES."
    slackAlertSettings(portal: SlackAlertPortal!): SlackAlertSettings!
    "Every Slack alert posted or tried, newest first, with search, sort and filters. Communications staff."
    slackAlertLogs(query: TableQueryInput): SlackAlertLogPage!
    "Counts behind the Slack logs page. Communications staff."
    slackAlertLogSummary: SlackAlertLogSummary!
  }

  extend type Mutation {
    """
    Pick the Slack channel each event is announced to; an empty channel turns
    that event off. Events left out keep their channel. Each channel must be one
    the Duncit bot can see. Support managers for SUPPORT, Finance managers for FINANCE, the Venues team for VENUES.
    """
    updateSlackAlertRoutes(portal: SlackAlertPortal!, routes: [SlackAlertRouteInput!]!): SlackAlertSettings!
    "Post a sample alert for one event to its saved channel, to check where and how it lands."
    sendSlackAlertTest(portal: SlackAlertPortal!, event: SlackAlertEvent!): SlackSendResult!
  }
`;
