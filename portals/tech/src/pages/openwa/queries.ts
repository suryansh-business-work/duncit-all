import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  Mutation,
  MutationOpenwaWriteArgs,
  MutationRunOpenwaLiveChecksArgs,
  MutationUpdateOpenwaSettingsArgs,
  OpenWaAccount,
  OpenWaAuditRow,
  OpenWaCapability,
  OpenWaChatHistory,
  OpenWaEvent,
  OpenWaEvidence,
  OpenWaHistoryMessage,
  OpenWaLiveCheckResult,
  OpenWaSettings,
  Query,
  QueryOpenwaAnalyticsArgs,
  QueryOpenwaAuditLogArgs,
  QueryOpenwaChatHistoryArgs,
  QueryOpenwaCoverageArgs,
  QueryOpenwaEventsArgs,
  QueryOpenwaReadArgs,
} from '@duncit/gql-types';

export type AccountView = OpenWaAccount;
export type AuditRow = OpenWaAuditRow;
export type CapabilityRow = OpenWaCapability;
export type ChatHistoryView = OpenWaChatHistory;
export type EventRow = OpenWaEvent;
export type EvidenceView = OpenWaEvidence;
export type MessageRow = OpenWaHistoryMessage;
export type LiveCheckRow = OpenWaLiveCheckResult;
export type SettingsView = OpenWaSettings;
export type DiagnosticsView = Query['openwaDiagnostics'];
export type CoverageView = Query['openwaCoverage'];
export type AnalyticsView = Query['openwaAnalytics'];

/** Everything an answer says about itself; `data_json` only where the page shows it. */
const EVIDENCE_FIELDS = gql`
  fragment OpenWaEvidenceFields on OpenWaEvidence {
    status verification source live synced_at timezone evidence_ids reasons
    scope { account_id account_phone chat_id chat_kind }
    capability { op tool access engines engine supported }
    page { limit offset returned has_more complete }
    error { code message http_status }
  }
`;

const WEBHOOK_FIELDS = gql`
  fragment OpenWaWebhookFields on OpenWaWebhookState { account_id status webhook_id active last_triggered_at message }
`;

export const OPENWA_ACCOUNTS: TypedDocumentNode<Pick<Query, 'openwaAccounts'>> = gql`
  query OpenWaAccounts { openwaAccounts { id phone name status is_primary blocked } }
`;

export const OPENWA_DIAGNOSTICS: TypedDocumentNode<Pick<Query, 'openwaDiagnostics'>> = gql`
  query OpenWaDiagnostics {
    openwaDiagnostics {
      checked_at reachable gateway_version assessed_version version_drift engine unassessed last_event_at events_last_24h delivery_failures
      accounts { id phone name status is_primary blocked }
      webhooks { ...OpenWaWebhookFields }
      checks { key state message }
      gateways { engine configured reachable version message }
    }
  }
  ${WEBHOOK_FIELDS}
`;

export const OPENWA_ENSURE_WEBHOOKS: TypedDocumentNode<Pick<Mutation, 'openwaEnsureWebhooks'>> = gql`
  mutation OpenWaEnsureWebhooks { openwaEnsureWebhooks { ...OpenWaWebhookFields } }
  ${WEBHOOK_FIELDS}
`;

export const OPENWA_CHAT_HISTORY: TypedDocumentNode<Pick<Query, 'openwaChatHistory'>, QueryOpenwaChatHistoryArgs> = gql`
  query OpenWaChatHistory($input: OpenWaHistoryInput!) {
    openwaChatHistory(input: $input) {
      live_read_at cache_newest_at
      evidence { ...OpenWaEvidenceFields }
      chat { jid kind name is_community community_jid description participants_count }
      messages {
        id chat_id direction sender_id sender_name sender_phone type text timestamp quoted_id quoted_text mentions forwarded
        has_media media_mime_type media_file_name media_size_bytes delivery_status
        reactions { emoji sender_id }
      }
    }
  }
  ${EVIDENCE_FIELDS}
`;

export const OPENWA_EVENTS: TypedDocumentNode<Pick<Query, 'openwaEvents'>, QueryOpenwaEventsArgs> = gql`
  query OpenWaEvents($filter: OpenWaEventFilter, $page: Int, $page_size: Int) {
    openwaEvents(filter: $filter, page: $page, page_size: $page_size) {
      total page page_size last_received_at
      items { id event account_id chat_id message_id occurred_at received_at deliveries idempotency_key data_json }
    }
  }
`;

export const OPENWA_COVERAGE: TypedDocumentNode<Pick<Query, 'openwaCoverage'>, QueryOpenwaCoverageArgs> = gql`
  query OpenWaCoverage($filter: OpenWaCoverageFilter) {
    openwaCoverage(filter: $filter) {
      assessed_version engine engines total tested verified gaps returned
      eligible mapped missing executable failed pending_verification excluded coverage_pct executable_pct verified_pct last_ok_at last_failed_at
      by_engine { engine connected can_run only_here coverage_pct }
      by_area_coverage { area eligible mapped executable verified coverage_pct }
      by_status { key count }
      by_access { key count }
      by_area { key count }
      by_reason { key count }
      rows {
        op method path area access status tool engines outward reason note enabled engine_supported executable verified last_ok_at last_failed_at last_failure gap input_schema_json
        test { verification checked_at http_status message }
      }
    }
  }
`;

export const OPENWA_LIVE_CHECKS: TypedDocumentNode<Pick<Mutation, 'runOpenwaLiveChecks'>, MutationRunOpenwaLiveChecksArgs> = gql`
  mutation RunOpenWaLiveChecks($account_id: String) {
    runOpenwaLiveChecks(account_id: $account_id) { op tool verification http_status message }
  }
`;

export const OPENWA_READ: TypedDocumentNode<Pick<Query, 'openwaRead'>, QueryOpenwaReadArgs> = gql`
  query OpenWaRead($capability: String!, $input_json: String, $reason: String) {
    openwaRead(capability: $capability, input_json: $input_json, reason: $reason) { ...OpenWaEvidenceFields data_json }
  }
  ${EVIDENCE_FIELDS}
`;

export const OPENWA_WRITE: TypedDocumentNode<Pick<Mutation, 'openwaWrite'>, MutationOpenwaWriteArgs> = gql`
  mutation OpenWaWrite($capability: String!, $input_json: String, $reason: String!) {
    openwaWrite(capability: $capability, input_json: $input_json, reason: $reason) { ...OpenWaEvidenceFields data_json }
  }
  ${EVIDENCE_FIELDS}
`;

export const OPENWA_ANALYTICS: TypedDocumentNode<Pick<Query, 'openwaAnalytics'>, QueryOpenwaAnalyticsArgs> = gql`
  query OpenWaAnalytics($days: Int) {
    openwaAnalytics(days: $days) {
      days since timezone calls events
      calls_by_day { day ok refused failed }
      top_capabilities { key count }
      by_via { key count }
      refusals_by_code { key count }
      sends_by_account { key count }
      events_by_type { key count }
    }
  }
`;

export const OPENWA_AUDIT: TypedDocumentNode<Pick<Query, 'openwaAuditLog'>, QueryOpenwaAuditLogArgs> = gql`
  query OpenWaAuditLog($filter: OpenWaAuditFilter, $page: Int, $page_size: Int) {
    openwaAuditLog(filter: $filter, page: $page, page_size: $page_size) {
      total page page_size
      items { id at user_id user_name via op tool access account_id chat_id outcome code http_status verification reason input_summary duration_ms }
    }
  }
`;

const SETTINGS_FIELDS = gql`
  fragment OpenWaSettingsFields on OpenWaSettings {
    read_roles write_roles destructive_roles assignable_roles disabled_capabilities blocked_accounts blocked_chats
    group_writes_need_allowlist allowed_write_chats writes_per_minute writes_per_hour sends_per_day_per_account
    event_retention_days audit_retention_days events_enabled webhook_url_set updated_by updated_at
  }
`;

export const OPENWA_SETTINGS: TypedDocumentNode<Pick<Query, 'openwaSettings'>> = gql`
  query OpenWaSettings { openwaSettings { ...OpenWaSettingsFields } }
  ${SETTINGS_FIELDS}
`;

export const UPDATE_OPENWA_SETTINGS: TypedDocumentNode<Pick<Mutation, 'updateOpenwaSettings'>, MutationUpdateOpenwaSettingsArgs> = gql`
  mutation UpdateOpenWaSettings($input: OpenWaSettingsInput!) { updateOpenwaSettings(input: $input) { ...OpenWaSettingsFields } }
  ${SETTINGS_FIELDS}
`;
