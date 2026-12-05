import gql from 'graphql-tag';

/**
 * WhatsApp delivery tracking: one log across AiSensy and OpenWA, a message in
 * full, the dashboard, webhook health, test pre-checks, and the few actions a
 * person may take (ask again, replay a webhook, send a failed message again).
 *
 * `message_status` is what the record says (SENT = the provider accepted it);
 * `delivery_status` is where the message really is: CREATED, QUEUED,
 * SUBMITTED, SENT, DELIVERED, READ, REPLIED, FAILED, REJECTED, SKIPPED,
 * EXPIRED or UNKNOWN. Only a receipt from WhatsApp moves it past SUBMITTED.
 */
export const whatsappDeliveryTypeDefs = gql`
  "One WhatsApp message in the unified log."
  type WhatsappDeliveryRow {
    id: ID!
    "MESSAGE (automatic, test, one-time code), RECIPIENT (a campaign send) or COMMUNICATION (OpenWA and other senders). Pass it with id to whatsappDeliveryMessage."
    kind: String!
    "AISENSY or OPENWA."
    provider: String!
    created_at: String
    updated_at: String
    recipient_name: String!
    phone: String!
    campaign: String!
    template: String!
    "Meta's template category: MARKETING, UTILITY, AUTHENTICATION or SERVICE. Empty when unknown."
    category: String!
    "AUTOMATIC, TEST, OTP, OUTREACH, AUTOMATION, CAMPAIGN, RETRY, MANUAL, BOT or MCP."
    source: String!
    "What the record says: SENT means the provider accepted it, not that it arrived."
    message_status: String!
    delivery_status: String!
    "The provider's own failure text."
    failure_reason: String!
    failure_code: String!
    "The rate at send time for an accepted message (an estimate); what AiSensy reported when it did."
    cost: Float!
    "AiSensy's submitted message id, or OpenWA's message id."
    message_id: String!
  }

  type WhatsappDeliveryPage {
    rows: [WhatsappDeliveryRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WhatsappPreviewButton {
    type: String!
    text: String!
    "The link as the approved template holds it."
    original_url: String!
    "The link the recipient got: the same as original_url for a static link; empty when its value was never recorded."
    final_url: String!
    value_known: Boolean!
  }

  "The message as the recipient's WhatsApp would draw it."
  type WhatsappMessagePreview {
    header: String!
    header_format: String!
    media_url: String!
    body: String!
    footer: String!
    buttons: [WhatsappPreviewButton!]!
    replies: [String!]!
    "A {{n}} the body needs that the message carried no value for."
    missing_params: [Int!]!
  }

  type WhatsappTimelineEntry {
    state: String!
    at: String!
    "WEBHOOK, RECONCILE, REPLAY, SUBMIT, RETRY, or RECORD for a time kept without an event behind it."
    source: String!
    detail: String!
  }

  type WhatsappRetryRef {
    id: ID!
    created_at: String
    delivery_status: String!
  }

  type WhatsappTrailWebhook {
    id: ID!
    at: String!
    event: String!
    result: String!
    processing_status: String!
    delivery_state: String!
    receipt_status: String!
    failure_code: String!
    failure_reason: String!
    error: String!
    replay_count: Int!
  }

  type WhatsappTrailApiCall {
    id: ID!
    at: String!
    operation: String!
    status_code: Int
    ok: Boolean!
    error: String!
    duration_ms: Int!
  }

  "One message in full."
  type WhatsappDeliveryMessage {
    id: ID!
    kind: String!
    provider: String!
    created_at: String
    updated_at: String
    recipient_name: String!
    phone: String!
    campaign: String!
    template_name: String!
    template_status: String!
    template_language: String!
    category: String!
    source: String!
    event_key: String!
    message_status: String!
    delivery_status: String!
    "PROVIDER_CONFIRMED (WhatsApp reported it), SUBMITTED_ONLY (only the provider's acceptance is known) or NOT_SENT."
    verification: String!
    message_id: String!
    "Meta's own message id, when a receipt carried it."
    wamid: String!
    params: [String!]!
    media_url: String!
    "The text of a free-form (OpenWA) message."
    text: String!
    preview: WhatsappMessagePreview
    "Why there is no preview: TEMPLATE_NOT_FOUND, FREE_TEXT, or what AiSensy said. Empty when there is one."
    preview_unavailable: String!
    timeline: [WhatsappTimelineEntry!]!
    submitted_at: String
    sent_at: String
    delivered_at: String
    read_at: String
    replied_at: String
    failed_at: String
    expired_at: String
    failure_code: String!
    failure_reason: String!
    "The WhatsApp error code the failure matches (e.g. 131026), worked out from the code or the provider's text. Empty when unknown."
    resolved_failure_code: String!
    msg_rate: Float!
    cost: Float!
    "What the provider reported billing; null when it did not report."
    actual_cost: Float
    retry_count: Int!
    retry_of: String!
    retries: [WhatsappRetryRef!]!
    initiated_by_id: String!
    initiated_by_name: String!
    last_checked_at: String
    check_error: String!
    "Whether AiSensy can be asked about it again now."
    can_refresh: Boolean!
    "Why it cannot be sent again: NOT_FAILED, ONE_TIME_CODE, CAMPAIGN_RECIPIENT, OTHER_PROVIDER. Empty when it can."
    retry_block: String!
    webhook_events: [WhatsappTrailWebhook!]!
    api_calls: [WhatsappTrailApiCall!]!
    "AiSensy's own answer to the send, redacted. Empty when it was not logged."
    provider_response: String!
  }

  "Counts for one provider (or ALL) in a window. Rates are percentages."
  type WhatsappDeliveryCounts {
    provider: String!
    attempts: Int!
    "Taken by the provider (it may have billed)."
    accepted: Int!
    pending: Int!
    "Rejected or skipped before the provider took it."
    not_sent: Int!
    sent: Int!
    delivered: Int!
    read: Int!
    replied: Int!
    failed: Int!
    expired: Int!
    unknown: Int!
    estimated_cost: Float!
    "delivered / accepted."
    delivery_rate: Float!
    "read / delivered."
    read_rate: Float!
    "replied / delivered."
    reply_rate: Float!
    "(failed + not sent) / attempts."
    failure_rate: Float!
  }

  type WhatsappDeliveryDay {
    day: String!
    provider: String!
    attempts: Int!
    accepted: Int!
    delivered: Int!
    read: Int!
    replied: Int!
    failed: Int!
    not_sent: Int!
  }

  type WhatsappDeliveryFailureReason {
    reason: String!
    code: String!
    count: Int!
  }

  type WhatsappCampaignPerformance {
    campaign: String!
    template: String!
    provider: String!
    attempts: Int!
    accepted: Int!
    delivered: Int!
    read: Int!
    replied: Int!
    failed: Int!
    estimated_cost: Float!
    delivery_rate: Float!
    read_rate: Float!
  }

  type WhatsappDeliveryStats {
    from: String!
    to: String!
    time_zone: String!
    total: WhatsappDeliveryCounts!
    providers: [WhatsappDeliveryCounts!]!
    daily: [WhatsappDeliveryDay!]!
    failure_reasons: [WhatsappDeliveryFailureReason!]!
    campaigns: [WhatsappCampaignPerformance!]!
    "What AiSensy reported billing for one-off sends; null when it reported nothing."
    actual_cost: Float
    wallet: WhatsappWallet
  }

  type WhatsappHealthCheck {
    "SECRET_CONFIGURED, PROJECT_API_CONFIGURED, RECEIPTS_ARRIVING, PROCESSING_FAILURES, REJECTED_POSTS or RECONCILER."
    key: String!
    "OK, WARN or FAIL."
    level: String!
    value: String!
  }

  type WhatsappWebhookHealth {
    status: String!
    checked_at: String!
    last_event_at: String!
    last_receipt_at: String!
    received_24h: Int!
    processed_24h: Int!
    duplicate_24h: Int!
    unmatched_24h: Int!
    failed_24h: Int!
    rejected_24h: Int!
    pending_reconcile: Int!
    last_reconcile_at: String!
    project_api_configured: Boolean!
    secret_configured: Boolean!
    checks: [WhatsappHealthCheck!]!
  }

  type WhatsappPreflightCheck {
    "CAMPAIGN, TEMPLATE_APPROVED, NUMBER, CONSENT or PARAMS."
    key: String!
    level: String!
    detail: String!
  }

  "What a test send would be refused for, asked before anything is sent or billed."
  type WhatsappTestPreflight {
    "No check FAILed."
    ok: Boolean!
    checks: [WhatsappPreflightCheck!]!
    template_name: String!
    template_status: String!
    template_category: String!
    campaign_status: String!
    estimated_cost: Float!
    preview: WhatsappMessagePreview
  }

  type WhatsappReconcileFound {
    matched: String!
    changed: Boolean!
    state: String!
  }

  "What asking AiSensy again found."
  type WhatsappRefreshResult {
    id: ID!
    found: [WhatsappReconcileFound!]!
    error: String!
    message: WhatsappDeliveryMessage
  }

  type WhatsappRetryResult {
    "The new log row, or empty when nothing was sent."
    log_id: String!
    "SUBMITTED when AiSensy accepted it, REJECTED when it refused."
    delivery_status: String!
    message_id: String!
    reason: String!
  }

  type AisensyTemplateList {
    templates: [AisensyTemplate!]!
    "AiSensy stopped the list short, so some templates may be missing."
    truncated: Boolean!
    fetched_at: String!
    error: String!
  }

  type AisensyCampaignDetail {
    id: String!
    name: String!
    status: String!
    type: String!
    template_name: String!
    template_status: String!
    template_category: String!
    template_language: String!
    media_url: String!
    fetched_at: String!
  }

  type AisensyOutcomeCount {
    "DELIVERED, READ, REPLIED, CLICKED or FAILED."
    outcome: String!
    count: Int!
  }

  type AisensyBilledUsage {
    category: String!
    messages: Int!
    credit: Float!
  }

  "What AiSensy counted for a campaign, beside what our own log counted."
  type AisensyCampaignAnalytics {
    campaign: AisensyCampaignDetail!
    from: String!
    to: String!
    provider_outcomes: [AisensyOutcomeCount!]!
    billed: [AisensyBilledUsage!]!
    local: WhatsappCampaignPerformance
  }

  type AisensyCapability {
    operation: String!
    supported: Boolean!
    reason: String!
  }

  extend type Query {
    "Every WhatsApp message across AiSensy and OpenWA, newest first. Filter on kind, provider, campaign, template, phone, message_id, category, source, message_status, delivery_status, failure_reason, failure_code, cost, created_at, updated_at; search covers name, phone, campaign, template, message id and failure."
    whatsappDeliveryLog(input: TableQueryInput): WhatsappDeliveryPage!
    "One message in full, by the kind and id a log row carries. Null when it no longer exists."
    whatsappDeliveryMessage(kind: String!, id: ID!): WhatsappDeliveryMessage
    "One message by AiSensy's submitted id, Meta's wamid or OpenWA's id. Null when no record has it."
    whatsappDeliveryByMessageId(message_id: String!): WhatsappDeliveryMessage
    "The dashboard for a window (default the last 7 days, at most 92). provider: AISENSY or OPENWA, or omit for both."
    whatsappDeliveryStats(from: String, to: String, provider: String): WhatsappDeliveryStats!
    "Whether delivery tracking is working: the webhook, its processing and the reconciler."
    whatsappWebhookHealth: WhatsappWebhookHealth!
    "Every check a test send would fail, before anything is sent."
    whatsappTestPreflight(input: SendWaTestInput!): WhatsappTestPreflight!
    "Every AiSensy template, paged through in full. fresh reads AiSensy again now."
    aisensyTemplateList(fresh: Boolean): AisensyTemplateList!
    "Templates with this exact name (one per language)."
    aisensyTemplatesByName(name: String!, language: String): [AisensyTemplate!]!
    "One template by AiSensy's id. Null when AiSensy has none with that id."
    aisensyTemplateById(id: ID!): AisensyTemplate
    aisensyCampaignDetail(name: String!): AisensyCampaignDetail!
    "AiSensy's counts and billing for one campaign in a window (default the last 7 days)."
    aisensyCampaignAnalytics(name: String!, from: String, to: String): AisensyCampaignAnalytics!
    "What can and cannot be done with AiSensy from here."
    aisensyCapabilities: [AisensyCapability!]!
  }

  extend type Mutation {
    "Ask AiSensy now about one message it accepted. Only for a one-off (MESSAGE) send; campaign sends are refreshed with their campaign. Never sends anything."
    refreshWhatsappDeliveryStatus(id: ID!): WhatsappRefreshResult!
    "Run the reconciler now over every message still waiting to hear from WhatsApp. Never sends anything. Returns how many were asked about."
    reconcileWhatsappDelivery: Int!
    "Apply a stored AiSensy webhook post again (one that FAILED or was UNMATCHED). Safe to repeat: a receipt already applied changes nothing."
    replayAisensyWebhook(id: ID!): AisensyWebhookLog!
    "Send a FAILED or REJECTED one-off message again, as a new log row. A paid message: confirm first. Never a one-time code, never past an opt-out or a switched-off scenario."
    retryWhatsappMessage(id: ID!): WhatsappRetryResult!
  }
`;
