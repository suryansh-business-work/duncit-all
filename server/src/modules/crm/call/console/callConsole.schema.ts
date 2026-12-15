import gql from 'graphql-tag';

/**
 * The Communications portal's Calls section: every CRM call with its carrier,
 * cost and recording; what each carrier cost over a period; the AI agent's
 * latency; each call's event timeline; and the Vobiz account's credit and
 * call records read live from Vobiz.
 */
export const crmCallConsoleTypeDefs = gql`
  type CrmCallLogTablePage {
    rows: [CommunicationLog!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One thing that happened on a CRM call: a webhook, a status, an AI turn with its latency, a recording, the cost, an error."
  type CrmCallEvent {
    id: ID!
    log_id: ID!
    provider: CallProvider!
    "PORTAL or AI."
    mode: String!
    "PLACED, STATUS, WEBHOOK, STREAM, AI_TURN, RECORDING, COST, CONTROL or ERROR."
    kind: String!
    "INFO, WARN or ERROR."
    level: String!
    message: String!
    "AI turns: the lead stopping to their words being transcribed."
    stt_ms: Float
    "AI turns: the words reaching the model to its first word back."
    llm_first_token_ms: Float
    "AI turns: the model's first word to the first sound of the voice."
    tts_first_audio_ms: Float
    "AI turns: the lead stopping to the agent's first sound."
    total_ms: Float
    "Extra facts as JSON ('' when none). Never a credential."
    data: String!
    created_at: String
  }

  type CrmCallEventTablePage {
    rows: [CrmCallEvent!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One carrier's calls over a period."
  type CrmCallProviderStats {
    provider: CallProvider!
    calls: Int!
    answered: Int!
    failed: Int!
    ai_calls: Int!
    talk_seconds: Int!
    "Sum of the billed cost of the calls whose cost has been read."
    cost: Float!
    "The currency of that cost ('' when none was read)."
    currency: String!
    "Calls whose cost has been read."
    costed_calls: Int!
    "Average cost of an answered, costed call."
    avg_cost_per_call: Float
  }

  "The real-time AI agent's average latency over a period, in milliseconds."
  type CrmAiLatencyStats {
    turns: Int!
    avg_stt_ms: Float
    avg_llm_first_token_ms: Float
    avg_tts_first_audio_ms: Float
    avg_total_ms: Float
    "95th percentile of the lead stopping to the agent's first sound."
    p95_total_ms: Float
  }

  type CrmCallStats {
    from: String!
    to: String!
    providers: [CrmCallProviderStats!]!
    ai_latency: CrmAiLatencyStats!
  }

  "The Vobiz account as Vobiz reports it right now."
  type VobizAccount {
    configured: Boolean!
    "Required VOBIZ fields still empty, by their Tech portal field name."
    missing: [String!]!
    currency: String!
    balance: Float
    "Balance minus reservations: what calls can still spend."
    available_balance: Float
    reserved: Float
    promotional_balance: Float
    credit_limit: Float
    postpaid: Boolean!
    low_balance_threshold: Float
    "The available balance is at or under the account's low-balance threshold."
    low_balance: Boolean!
    "Per-minute rate of the account's price tier."
    rate_per_minute: Float
    billing_increment_seconds: Int
    minimum_duration_seconds: Int
    "Why the account could not be read; '' when it was."
    error: String!
  }

  "One call record (CDR) as Vobiz keeps it."
  type VobizCallRecord {
    uuid: String!
    from: String!
    to: String!
    direction: String!
    duration: Int!
    billsec: Int!
    total_cost: Float
    streaming_cost: Float
    currency: String!
    hangup_cause: String!
    hangup_source: String!
    answered_at: String
    started_at: String
    ended_at: String
    "The CRM call log this record belongs to, when it is one of ours."
    log_id: ID
  }

  type VobizCallRecordSummary {
    total_calls: Int!
    answered_calls: Int!
    total_cost: Float!
    billable_seconds: Int!
    duration_seconds: Int!
  }

  type VobizCallRecordPage {
    rows: [VobizCallRecord!]!
    total: Int!
    page: Int!
    per_page: Int!
    summary: VobizCallRecordSummary!
    "Why the records could not be read; '' when they were."
    error: String!
  }

  extend type Query {
    "Every CRM call, server-paged: carrier, status, cost, recording, transcript. provider narrows it to one carrier."
    crmCallLogsTable(query: TableQueryInput, provider: CallProvider): CrmCallLogTablePage!
    "Calls, answers, talk time and cost per carrier, and the AI agent's latency, over the last \`days\` (default 30, at most 366)."
    crmCallStats(days: Int): CrmCallStats!
    "One call's timeline, oldest first."
    crmCallEvents(log_id: ID!): [CrmCallEvent!]!
    "Every call's events, server-paged (filter by provider, kind, level, mode or log_id)."
    crmCallEventsTable(query: TableQueryInput): CrmCallEventTablePage!
    "The Vobiz account's balance and price tier, read live from Vobiz."
    vobizAccount: VobizAccount!
    "Vobiz's own call records with their cost. Dates are YYYY-MM-DD and need both ends; from_number and to_number narrow to one number (E.164)."
    vobizCallRecords(page: Int, per_page: Int, start_date: String, end_date: String, from_number: String, to_number: String): VobizCallRecordPage!
    "One call's record (CDR) from Vobiz by its CallUUID: both numbers, direction, ring and talk time, cost, hangup cause. Null until Vobiz has written it."
    vobizCallRecord(call_uuid: String!): VobizCallRecord
    "A call's live status on Vobiz (ringing, in-progress…), or null once it is no longer live."
    vobizLiveCallStatus(call_uuid: String!): String
  }

  extend type Mutation {
    "Read a Vobiz call's cost again from its call record (it is read automatically after each call). Returns the updated log."
    refreshCrmCallCost(log_id: ID!): CommunicationLog
  }
`;
