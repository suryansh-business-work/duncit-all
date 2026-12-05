import gql from 'graphql-tag';

/**
 * The AiSensy API and webhook logs, read-only. Rows are written by the server
 * itself (aisensy.logs.service) and expire after 180 days.
 */
export const aisensyLogTypeDefs = gql`
  """
  One HTTP call the server made to AiSensy. Bodies are redacted: keys, secrets
  and tokens removed, phone numbers masked to their last four digits, cut to
  8 KB. Kept 180 days.
  """
  type AisensyApiLog {
    id: ID!
    "When the call finished (ISO 8601)."
    at: String!
    "What was asked: campaign.send, campaign.create, campaign.list, campaign.audience, campaign.analytics, template.create, template.list, template.delete, message.send or project.get."
    operation: String!
    method: String!
    "The URL path, without host or query string."
    path: String!
    "The HTTP status AiSensy answered with; null when no answer came back (timeout, refused connection)."
    status_code: Int
    duration_ms: Int!
    "Whether AiSensy accepted the call."
    ok: Boolean!
    "Why it failed, as the server reported it. Empty when it succeeded."
    error: String!
    "The redacted request body, as JSON text. Empty for a call with no body."
    request_body: String!
    "The redacted answer, as JSON text."
    response_body: String!
    "The person whose action caused the call; empty for the server's own sends."
    actor_id: String!
    "The AiSensy number the call was made as; empty is the main number."
    account: String!
    campaign_id: String!
    campaign_name: String!
    template_id: String!
    template_name: String!
    message_id: String!
  }

  type AisensyApiLogPage {
    rows: [AisensyApiLog!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input AisensyApiLogFilter {
    "Calls at or after this ISO 8601 date-time."
    from: String
    "Calls at or before this ISO 8601 date-time."
    to: String
    "One operation, e.g. campaign.send."
    operation: String
    "true for accepted calls only, false for failed ones only."
    ok: Boolean
    "An exact message id, campaign id, campaign name, template id or template name."
    search: String
  }

  enum AisensyWebhookResult {
    ACCEPTED
    REJECTED
  }

  """
  One post AiSensy made to the server's webhook, accepted or refused. The
  payload is redacted the same way as the API log; a refused secret is never
  stored. Kept 180 days.
  """
  type AisensyWebhookLog {
    id: ID!
    "When it arrived (ISO 8601)."
    at: String!
    "message, receipt.delivered, receipt.read, receipt.failed, ignored, or unknown when refused before it was read."
    event: String!
    result: AisensyWebhookResult!
    "Why it was refused or ignored: SECRET_MISSING, SECRET_WRONG, SECRET_NOT_CONFIGURED, UNKNOWN_ACCOUNT, NO_TEXT_OR_RECEIPT. Empty otherwise."
    reason: String!
    "The AiSensy number whose address it was posted to."
    account: String!
    "The redacted payload, as JSON text. Empty when it was refused before the body was read."
    payload: String!
    message_id: String!
    campaign_id: String!
    "What became of an accepted post: RECEIVED (taken, not yet applied), PROCESSED (applied to a message), DUPLICATE (already known, nothing changed), UNMATCHED (no message has that id), FAILED (applying it went wrong; it can be replayed). Empty for a refused post or one from before this was recorded."
    processing_status: String!
    "When it was applied (ISO 8601); null until then."
    processed_at: String
    processing_ms: Int!
    "How many times a person replayed it."
    replay_count: Int!
    "Why applying it failed. Empty otherwise."
    error: String!
    "MESSAGE (a one-off send) or RECIPIENT (a campaign send) when it matched one; empty otherwise."
    matched_kind: String!
    matched_id: String!
    "The delivery state the message is in after this post."
    delivery_state: String!
    "The provider's own status word in the receipt, exactly as sent."
    receipt_status: String!
    "When the provider says it happened (ISO 8601); null when the receipt carried no time."
    receipt_at: String
    "Meta's message id, when the receipt carried it."
    wamid: String!
    failure_code: String!
    "The provider's own failure text."
    failure_reason: String!
    "The provider's id for this event, used to spot repeats."
    event_id: String!
  }

  type AisensyWebhookLogPage {
    rows: [AisensyWebhookLog!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input AisensyWebhookLogFilter {
    "Posts at or after this ISO 8601 date-time."
    from: String
    "Posts at or before this ISO 8601 date-time."
    to: String
    "One event, e.g. receipt.delivered."
    event: String
    result: AisensyWebhookResult
    "RECEIVED, PROCESSED, DUPLICATE, UNMATCHED or FAILED."
    processing_status: String
    "An exact message id, Meta message id (wamid) or campaign id."
    search: String
  }

  extend type Query {
    "Every call the server made to AiSensy, newest first. page starts at 1; page_size is 1 to 100 (default 25)."
    aisensyApiLogs(filter: AisensyApiLogFilter, page: Int, page_size: Int): AisensyApiLogPage!
    "Every webhook post from AiSensy, accepted or refused, newest first. page starts at 1; page_size is 1 to 100 (default 25)."
    aisensyWebhookLogs(filter: AisensyWebhookLogFilter, page: Int, page_size: Int): AisensyWebhookLogPage!
    "One webhook post by its id, as aisensyWebhookLogs lists it. Null when it is not (or no longer) kept."
    aisensyWebhookLog(id: ID!): AisensyWebhookLog
  }
`;
