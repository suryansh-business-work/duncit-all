import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  CommsCallSummary,
  CommsTranscriptSegment,
  CommunicationLog,
  CrmCallEvent,
  CrmCallStats,
  MutationRefreshCrmCallCostArgs,
  QueryCrmCallEventsArgs,
  QueryCrmCallLogsTableArgs,
  QueryCrmCallStatsArgs,
  QueryVobizCallRecordArgs,
  QueryVobizCallRecordsArgs,
  QueryVobizLiveCallStatusArgs,
  VobizAccount,
  VobizCallRecord,
  VobizCallRecordSummary,
} from '@duncit/gql-types';

export type { CrmCallEvent, CrmCallProviderStats, CrmAiLatencyStats, VobizAccount } from '@duncit/gql-types';

/** One CRM call as the Calls table and its drawer read it. */
export type CallLogRow = Pick<
  CommunicationLog,
  | 'id'
  | 'entity_type'
  | 'direction'
  | 'call_purpose'
  | 'answered_at'
  | 'external_id'
  | 'contact_name'
  | 'contact_value'
  | 'status'
  | 'error_message'
  | 'duration_seconds'
  | 'recording_url'
  | 'transcript'
  | 'from_number'
  | 'mode'
  | 'call_provider'
  | 'ai_engine'
  | 'ai_model'
  | 'cost_amount'
  | 'cost_currency'
  | 'billed_seconds'
  | 'hangup_cause'
  | 'created_by'
  | 'created_at'
> & {
  transcript_segments: Array<Pick<CommsTranscriptSegment, 'seq' | 'speaker' | 'text' | 'at'>>;
  summary: Pick<CommsCallSummary, 'status' | 'text' | 'sentiment' | 'outcome'>;
};

export type VobizRecordRow = Omit<VobizCallRecord, '__typename'>;

/** One call's record as the call drawer reads it (the CRM log is already open). */
export type VobizCallRecordDetail = Omit<VobizRecordRow, 'log_id'>;

export interface VobizRecordPage {
  rows: VobizRecordRow[];
  total: number;
  summary: Omit<VobizCallRecordSummary, '__typename'>;
  error: string;
}

const CALL_LOG_FIELDS = gql`
  fragment CrmCallLogFields on CommunicationLog {
    id
    entity_type
    direction
    call_purpose
    answered_at
    external_id
    contact_name
    contact_value
    status
    error_message
    duration_seconds
    recording_url
    transcript
    transcript_segments {
      seq
      speaker
      text
      at
    }
    summary {
      status
      text
      sentiment
      outcome
    }
    from_number
    mode
    call_provider
    ai_engine
    ai_model
    cost_amount
    cost_currency
    billed_seconds
    hangup_cause
    created_by
    created_at
  }
`;

export const CRM_CALL_LOGS_TABLE: TypedDocumentNode<
  { crmCallLogsTable: { rows: CallLogRow[]; total: number } },
  QueryCrmCallLogsTableArgs
> = gql`
  query CrmCallLogsTable($query: TableQueryInput, $provider: CallProvider) {
    crmCallLogsTable(query: $query, provider: $provider) {
      total
      rows {
        ...CrmCallLogFields
      }
    }
  }
  ${CALL_LOG_FIELDS}
`;

export const CRM_CALL_STATS: TypedDocumentNode<{ crmCallStats: CrmCallStats }, QueryCrmCallStatsArgs> = gql`
  query CrmCallStats($days: Int) {
    crmCallStats(days: $days) {
      from
      to
      providers {
        provider
        calls
        answered
        failed
        ai_calls
        talk_seconds
        cost
        currency
        costed_calls
        avg_cost_per_call
      }
      ai_latency {
        turns
        avg_stt_ms
        avg_llm_first_token_ms
        avg_tts_first_audio_ms
        avg_total_ms
        p95_total_ms
      }
    }
  }
`;

const CALL_EVENT_FIELDS = gql`
  fragment CrmCallEventFields on CrmCallEvent {
    id
    log_id
    provider
    mode
    kind
    level
    message
    stt_ms
    llm_first_token_ms
    tts_first_audio_ms
    total_ms
    data
    created_at
  }
`;

export const CRM_CALL_EVENTS: TypedDocumentNode<{ crmCallEvents: CrmCallEvent[] }, QueryCrmCallEventsArgs> = gql`
  query CrmCallEvents($log_id: ID!) {
    crmCallEvents(log_id: $log_id) {
      ...CrmCallEventFields
    }
  }
  ${CALL_EVENT_FIELDS}
`;

export const CRM_CALL_EVENTS_TABLE = gql`
  query CrmCallEventsTable($query: TableQueryInput) {
    crmCallEventsTable(query: $query) {
      total
      rows {
        ...CrmCallEventFields
      }
    }
  }
  ${CALL_EVENT_FIELDS}
`;

export const VOBIZ_ACCOUNT: TypedDocumentNode<{ vobizAccount: VobizAccount }> = gql`
  query VobizAccount {
    vobizAccount {
      configured
      missing
      currency
      balance
      available_balance
      reserved
      promotional_balance
      credit_limit
      postpaid
      low_balance_threshold
      low_balance
      rate_per_minute
      billing_increment_seconds
      minimum_duration_seconds
      error
    }
  }
`;

const VOBIZ_RECORD_FIELDS = gql`
  fragment VobizCallRecordFields on VobizCallRecord {
    uuid
    from
    to
    direction
    duration
    billsec
    total_cost
    streaming_cost
    currency
    hangup_cause
    hangup_source
    answered_at
    started_at
    ended_at
  }
`;

export const VOBIZ_CALL_RECORDS: TypedDocumentNode<
  { vobizCallRecords: VobizRecordPage },
  QueryVobizCallRecordsArgs
> = gql`
  query VobizCallRecords(
    $page: Int
    $per_page: Int
    $start_date: String
    $end_date: String
    $from_number: String
    $to_number: String
  ) {
    vobizCallRecords(
      page: $page
      per_page: $per_page
      start_date: $start_date
      end_date: $end_date
      from_number: $from_number
      to_number: $to_number
    ) {
      total
      error
      rows {
        ...VobizCallRecordFields
        log_id
      }
      summary {
        total_calls
        answered_calls
        total_cost
        billable_seconds
        duration_seconds
      }
    }
  }
  ${VOBIZ_RECORD_FIELDS}
`;

export const VOBIZ_CALL_RECORD: TypedDocumentNode<
  { vobizCallRecord: VobizCallRecordDetail | null },
  QueryVobizCallRecordArgs
> = gql`
  query VobizCallRecord($call_uuid: String!) {
    vobizCallRecord(call_uuid: $call_uuid) {
      ...VobizCallRecordFields
    }
  }
  ${VOBIZ_RECORD_FIELDS}
`;

export const VOBIZ_LIVE_CALL_STATUS: TypedDocumentNode<
  { vobizLiveCallStatus: string | null },
  QueryVobizLiveCallStatusArgs
> = gql`
  query VobizLiveCallStatus($call_uuid: String!) {
    vobizLiveCallStatus(call_uuid: $call_uuid)
  }
`;

export const REFRESH_CRM_CALL_COST: TypedDocumentNode<
  { refreshCrmCallCost: CallLogRow | null },
  MutationRefreshCrmCallCostArgs
> = gql`
  mutation RefreshCrmCallCost($log_id: ID!) {
    refreshCrmCallCost(log_id: $log_id) {
      ...CrmCallLogFields
    }
  }
  ${CALL_LOG_FIELDS}
`;
