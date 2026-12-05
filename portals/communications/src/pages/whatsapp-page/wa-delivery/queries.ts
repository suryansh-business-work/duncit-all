import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  AisensyCapability,
  AisensyWebhookLog,
  MutationRefreshWhatsappDeliveryStatusArgs,
  MutationReplayAisensyWebhookArgs,
  MutationRetryWhatsappMessageArgs,
  QueryAisensyWebhookLogsArgs,
  QueryWhatsappDeliveryMessageArgs,
  QueryWhatsappDeliveryStatsArgs,
  QueryWhatsappTestPreflightArgs,
  WhatsappDeliveryCounts,
  WhatsappDeliveryMessage,
  WhatsappDeliveryRow,
  WhatsappDeliveryFailureReason,
  WhatsappCampaignPerformance,
  WhatsappDeliveryDay,
  WhatsappRetryResult,
  WhatsappTestPreflight,
  WhatsappWebhookHealth,
} from '@duncit/gql-types';

/**
 * Delivery tracking: the unified message log, one message in full, the
 * dashboard, the webhook's log and health, test pre-checks, and the three
 * actions (ask AiSensy again, replay a webhook post, send a failed message
 * again). The MCP aisensy_* tools run these same operations.
 */

export type DeliveryRow = Omit<WhatsappDeliveryRow, '__typename'>;
export type DeliveryMessage = Omit<WhatsappDeliveryMessage, '__typename'>;
export type WebhookRow = Omit<AisensyWebhookLog, '__typename'>;
export type DeliveryCounts = Omit<WhatsappDeliveryCounts, '__typename'>;

export interface DeliveryStatsData {
  from: string;
  to: string;
  time_zone: string;
  total: DeliveryCounts;
  daily: Omit<WhatsappDeliveryDay, '__typename'>[];
  failure_reasons: Omit<WhatsappDeliveryFailureReason, '__typename'>[];
  campaigns: Omit<WhatsappCampaignPerformance, '__typename'>[];
  actual_cost: number | null;
}

export const WHATSAPP_DELIVERY_LOG = gql`
  query WhatsappDeliveryLog($input: TableQueryInput) {
    whatsappDeliveryLog(input: $input) {
      rows {
        id
        kind
        provider
        created_at
        updated_at
        recipient_name
        phone
        campaign
        template
        category
        source
        message_status
        delivery_status
        failure_reason
        failure_code
        cost
        message_id
      }
      total
      page
      page_size
    }
  }
`;

const PREVIEW_FIELDS = `
  header
  header_format
  media_url
  body
  footer
  buttons { type text original_url final_url value_known }
  replies
  missing_params
`;

const MESSAGE_FIELDS = `
  id kind provider created_at updated_at recipient_name phone campaign template_name template_status
  template_language category source event_key message_status delivery_status verification message_id wamid
  params media_url text preview { ${PREVIEW_FIELDS} } preview_unavailable
  timeline { state at source detail }
  submitted_at sent_at delivered_at read_at replied_at failed_at expired_at
  failure_code failure_reason resolved_failure_code msg_rate cost actual_cost
  retry_count retry_of retries { id created_at delivery_status }
  initiated_by_id initiated_by_name last_checked_at check_error can_refresh retry_block
  webhook_events { id at event result processing_status delivery_state receipt_status failure_code failure_reason error replay_count }
  api_calls { id at operation status_code ok error duration_ms }
  provider_response
`;

export const WHATSAPP_DELIVERY_MESSAGE: TypedDocumentNode<
  { whatsappDeliveryMessage: DeliveryMessage | null },
  QueryWhatsappDeliveryMessageArgs
> = gql`
  query WhatsappDeliveryMessage($kind: String!, $id: ID!) {
    whatsappDeliveryMessage(kind: $kind, id: $id) { ${MESSAGE_FIELDS} }
  }
`;

const COUNT_FIELDS =
  'provider attempts accepted pending not_sent sent delivered read replied failed expired unknown estimated_cost delivery_rate read_rate reply_rate failure_rate';

export const WHATSAPP_DELIVERY_STATS: TypedDocumentNode<{ whatsappDeliveryStats: DeliveryStatsData }, QueryWhatsappDeliveryStatsArgs> = gql`
  query WhatsappDeliveryStats($from: String, $to: String, $provider: String) {
    whatsappDeliveryStats(from: $from, to: $to, provider: $provider) {
      from
      to
      time_zone
      total { ${COUNT_FIELDS} }
      daily { day provider attempts accepted delivered read replied failed not_sent }
      failure_reasons { reason code count }
      campaigns { campaign template provider attempts accepted delivered read replied failed estimated_cost delivery_rate read_rate }
      actual_cost
    }
  }
`;

export const WHATSAPP_WEBHOOK_HEALTH: TypedDocumentNode<
  { whatsappWebhookHealth: Omit<WhatsappWebhookHealth, '__typename'>; aisensyCapabilities: Omit<AisensyCapability, '__typename'>[] },
  Record<string, never>
> = gql`
  query WhatsappWebhookHealth {
    whatsappWebhookHealth {
      status
      checked_at
      last_event_at
      last_receipt_at
      received_24h
      processed_24h
      duplicate_24h
      unmatched_24h
      failed_24h
      rejected_24h
      pending_reconcile
      last_reconcile_at
      project_api_configured
      secret_configured
      checks { key level value }
    }
    aisensyCapabilities { operation supported reason }
  }
`;

const WEBHOOK_FIELDS = `
  id at event result reason account payload message_id campaign_id processing_status processed_at processing_ms
  replay_count error matched_kind matched_id delivery_state receipt_status receipt_at wamid failure_code failure_reason event_id
`;

export const AISENSY_WEBHOOK_LOGS: TypedDocumentNode<
  { aisensyWebhookLogs: { rows: WebhookRow[]; total: number; page: number; page_size: number } },
  QueryAisensyWebhookLogsArgs
> = gql`
  query DeliveryWebhookLogs($filter: AisensyWebhookLogFilter, $page: Int, $page_size: Int) {
    aisensyWebhookLogs(filter: $filter, page: $page, page_size: $page_size) {
      rows { ${WEBHOOK_FIELDS} }
      total
      page
      page_size
    }
  }
`;

export const REFRESH_WHATSAPP_DELIVERY: TypedDocumentNode<
  { refreshWhatsappDeliveryStatus: { id: string; error: string; found: { matched: string; changed: boolean; state: string }[]; message: DeliveryMessage | null } },
  MutationRefreshWhatsappDeliveryStatusArgs
> = gql`
  mutation RefreshWhatsappDelivery($id: ID!) {
    refreshWhatsappDeliveryStatus(id: $id) {
      id
      error
      found { matched changed state }
      message { ${MESSAGE_FIELDS} }
    }
  }
`;

export const RETRY_WHATSAPP_MESSAGE: TypedDocumentNode<
  { retryWhatsappMessage: Omit<WhatsappRetryResult, '__typename'> },
  MutationRetryWhatsappMessageArgs
> = gql`
  mutation RetryWhatsappMessage($id: ID!) {
    retryWhatsappMessage(id: $id) {
      log_id
      delivery_status
      message_id
      reason
    }
  }
`;

export const REPLAY_AISENSY_WEBHOOK: TypedDocumentNode<{ replayAisensyWebhook: WebhookRow }, MutationReplayAisensyWebhookArgs> = gql`
  mutation ReplayAisensyWebhook($id: ID!) {
    replayAisensyWebhook(id: $id) { ${WEBHOOK_FIELDS} }
  }
`;

export const RECONCILE_WHATSAPP_DELIVERY: TypedDocumentNode<{ reconcileWhatsappDelivery: number }, Record<string, never>> = gql`
  mutation ReconcileWhatsappDelivery {
    reconcileWhatsappDelivery
  }
`;

export type PreflightResult = Omit<WhatsappTestPreflight, '__typename'>;

export const WHATSAPP_TEST_PREFLIGHT: TypedDocumentNode<{ whatsappTestPreflight: PreflightResult }, QueryWhatsappTestPreflightArgs> = gql`
  query WhatsappTestPreflight($input: SendWaTestInput!) {
    whatsappTestPreflight(input: $input) {
      ok
      checks { key level detail }
      template_name
      template_status
      template_category
      campaign_status
      estimated_cost
      preview { ${PREVIEW_FIELDS} }
    }
  }
`;
