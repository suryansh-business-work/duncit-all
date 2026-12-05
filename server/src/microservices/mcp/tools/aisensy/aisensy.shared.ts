import { parse } from 'graphql';
import { z } from 'zod';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';

/**
 * What every aisensy_* tool shares: where it is listed, the GraphQL it runs
 * (always the portal's own, as the signed-in person, so each resolver's role
 * check decides), and the argument shapes. Nothing here fabricates a result:
 * a tool returns what the server answered, and says so when it is nothing.
 */

export const LISTED_ON = [GATEWAY_ENDPOINT, 'communications'] as const;

export const DELIVERY_STATES = ['CREATED', 'QUEUED', 'SUBMITTED', 'SENT', 'DELIVERED', 'READ', 'REPLIED', 'FAILED', 'REJECTED', 'SKIPPED', 'EXPIRED', 'UNKNOWN'] as const;

export const isoDate = z.string().trim().datetime({ offset: true }).optional();
export const messageId = z.string().trim().min(1).max(200).describe("AiSensy's submitted message id, Meta's wamid, or OpenWA's message id.");
export const logId = z.string().trim().regex(/^[a-f\d]{24}$/i, 'must be a 24-character log id').describe('The id of a row in the WhatsApp delivery log.');
export const pageArgs = {
  page: z.number().int().min(1).max(10_000).optional().describe('Page, from 1.'),
  page_size: z.number().int().min(1).max(100).optional().describe('Rows per page, 1 to 100 (default 25).'),
};

const PREVIEW = `preview { header header_format media_url body footer buttons { type text original_url final_url value_known } replies missing_params }`;

export const MESSAGE_FIELDS = `
  id kind provider created_at updated_at recipient_name phone campaign template_name template_status template_language
  category source event_key message_status delivery_status verification message_id wamid params media_url text
  ${PREVIEW} preview_unavailable
  timeline { state at source detail }
  submitted_at sent_at delivered_at read_at replied_at failed_at expired_at
  failure_code failure_reason resolved_failure_code msg_rate cost actual_cost
  retry_count retry_of retries { id created_at delivery_status }
  initiated_by_id initiated_by_name last_checked_at check_error can_refresh retry_block
  webhook_events { id at event result processing_status delivery_state receipt_status failure_code failure_reason error replay_count }
  api_calls { id at operation status_code ok error duration_ms }
  provider_response
`;

const ROW_FIELDS = 'id kind provider created_at updated_at recipient_name phone campaign template category source message_status delivery_status failure_reason failure_code cost message_id';

export const DELIVERY_LOG = parse(`
  query McpAisensyDeliveryLog($input: TableQueryInput) {
    whatsappDeliveryLog(input: $input) { rows { ${ROW_FIELDS} } total page page_size }
  }
`);

export const MESSAGE = parse(`
  query McpAisensyMessage($kind: String!, $id: ID!) { whatsappDeliveryMessage(kind: $kind, id: $id) { ${MESSAGE_FIELDS} } }
`);

export const MESSAGE_BY_ID = parse(`
  query McpAisensyMessageById($message_id: String!) { whatsappDeliveryByMessageId(message_id: $message_id) { ${MESSAGE_FIELDS} } }
`);

const COUNTS = 'provider attempts accepted pending not_sent sent delivered read replied failed expired unknown estimated_cost delivery_rate read_rate reply_rate failure_rate';

export const STATS = parse(`
  query McpAisensyStats($from: String, $to: String, $provider: String) {
    whatsappDeliveryStats(from: $from, to: $to, provider: $provider) {
      from to time_zone total { ${COUNTS} } providers { ${COUNTS} }
      failure_reasons { reason code count }
      campaigns { campaign template provider attempts accepted delivered read replied failed estimated_cost delivery_rate read_rate }
      actual_cost
      wallet { configured balance currency tier daily_limit daily_limit_state quality status low low_at checked_at error }
    }
  }
`);

export const WEBHOOK_HEALTH = parse(`
  query McpAisensyWebhookHealth {
    whatsappWebhookHealth {
      status checked_at last_event_at last_receipt_at received_24h processed_24h duplicate_24h unmatched_24h failed_24h rejected_24h
      pending_reconcile last_reconcile_at project_api_configured secret_configured checks { key level value }
    }
  }
`);

const WEBHOOK_FIELDS =
  'id at event result reason account payload message_id campaign_id processing_status processed_at processing_ms replay_count error matched_kind matched_id delivery_state receipt_status receipt_at wamid failure_code failure_reason event_id';

export const WEBHOOK_LOGS = parse(`
  query McpAisensyWebhookLogs($filter: AisensyWebhookLogFilter, $page: Int, $page_size: Int) {
    aisensyWebhookLogs(filter: $filter, page: $page, page_size: $page_size) { rows { ${WEBHOOK_FIELDS} } total page page_size }
  }
`);

export const WEBHOOK_LOG = parse(`
  query McpAisensyWebhookLog($id: ID!) { aisensyWebhookLog(id: $id) { ${WEBHOOK_FIELDS} } }
`);

export const REPLAY_WEBHOOK = parse(`
  mutation McpAisensyReplayWebhook($id: ID!) { replayAisensyWebhook(id: $id) { ${WEBHOOK_FIELDS} } }
`);

export const REFRESH = parse(`
  mutation McpAisensyRefresh($id: ID!) {
    refreshWhatsappDeliveryStatus(id: $id) { id error found { matched changed state } message { ${MESSAGE_FIELDS} } }
  }
`);

export const RECONCILE = parse(`mutation McpAisensyReconcile { reconcileWhatsappDelivery }`);

const TEMPLATE_FIELDS =
  'id name status category language body param_count header header_format needs_media footer buttons cta_buttons { type text url url_param } rejected_reason quality';

export const TEMPLATE_LIST = parse(`
  query McpAisensyTemplates($fresh: Boolean) { aisensyTemplateList(fresh: $fresh) { templates { ${TEMPLATE_FIELDS} } truncated fetched_at error } }
`);

export const TEMPLATES_BY_NAME = parse(`
  query McpAisensyTemplatesByName($name: String!, $language: String) { aisensyTemplatesByName(name: $name, language: $language) { ${TEMPLATE_FIELDS} } }
`);

export const TEMPLATE_BY_ID = parse(`
  query McpAisensyTemplateById($id: ID!) { aisensyTemplateById(id: $id) { ${TEMPLATE_FIELDS} } }
`);

export const DELETE_TEMPLATE = parse(`mutation McpAisensyDeleteTemplate($template_id: ID!) { deleteAisensyTemplate(template_id: $template_id) }`);

const CAMPAIGN_FIELDS = 'id name status type template_name template_status template_category template_language media_url fetched_at';

export const CAMPAIGN = parse(`
  query McpAisensyCampaign($name: String!) { aisensyCampaignDetail(name: $name) { ${CAMPAIGN_FIELDS} } }
`);

export const CAMPAIGN_ANALYTICS = parse(`
  query McpAisensyCampaignAnalytics($name: String!, $from: String, $to: String) {
    aisensyCampaignAnalytics(name: $name, from: $from, to: $to) {
      campaign { ${CAMPAIGN_FIELDS} } from to provider_outcomes { outcome count } billed { category messages credit }
      local { campaign template provider attempts accepted delivered read replied failed estimated_cost delivery_rate read_rate }
    }
  }
`);

export const CAPABILITIES = parse(`query McpAisensyCapabilities { aisensyCapabilities { operation supported reason } }`);

export const WALLET = parse(`
  query McpAisensyWallet($fresh: Boolean) {
    whatsappWallet(fresh: $fresh) {
      configured balance currency tier tier_source daily_limit daily_limit_state quality status plan plan_renews_on
      active_users active_users_quota number name low low_at checked_at error
    }
  }
`);

export const RETRY = parse(`
  mutation McpAisensyRetry($id: ID!) { retryWhatsappMessage(id: $id) { log_id delivery_status message_id reason } }
`);

/** A table filter, as the log's TableQueryInput takes it. */
export const eq = (field: string, value: string) => ({ field, op: 'eq', value });
export const inList = (field: string, values: readonly string[]) => ({ field, op: 'in', values });
export const between = (field: string, from?: string, to?: string) =>
  from || to ? [{ field, op: 'between', values: [from ?? '1970-01-01T00:00:00.000Z', to ?? new Date().toISOString()] }] : [];
