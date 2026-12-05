import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { McpToolCallModel, type IMcpToolCall } from '@microservices/mcp/usage/usage.model';
import { AutomationRunModel, type IAutomationRun, type WhatsappProvider } from '../automation.model';

/**
 * The two reads the Agents portal's Sessions and MCP log pages make.
 *
 * A SESSION is one run: one person talking with one bot on one number, from the
 * message that started it to the end. The row carries the last line and the
 * count; the full transcript comes from `automationRun`, the same record the AI
 * portal's run history reads. The MCP log is the MCP call log narrowed to the
 * tools that build, run or connect WhatsApp bots.
 */

const SESSION_TABLE: TableEntityConfig = {
  searchFields: ['contact.phone', 'contact.name', 'flow_name', 'trigger_text'],
  sortFields: { created_at: 'created_at', updated_at: 'updated_at', flow_name: 'flow_name', status: 'status' },
  filterFields: {
    status: { type: 'enum' },
    mode: { type: 'enum' },
    account_key: { type: 'string' },
    flow_id: { type: 'string' },
    contact_phone: { path: 'contact.phone', type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { updated_at: -1 },
};

/** A provider's runs; an AiSensy run started before providers existed carries none and is AiSensy's. */
const providerFilter = (provider: WhatsappProvider) => ({
  channel: 'WHATSAPP',
  provider: provider === 'AISENSY' ? { $in: ['AISENSY', null] } : provider,
});

const toSessionRow = (doc: IAutomationRun) => {
  const last = doc.messages.at(-1);
  return {
    id: String(doc._id),
    flow_id: String(doc.flow_id),
    flow_name: doc.flow_name,
    account_key: doc.account_key || 'default',
    mode: doc.mode,
    status: doc.status,
    contact_name: doc.contact?.name ?? '',
    contact_phone: doc.contact?.phone ?? '',
    message_count: doc.messages.length,
    last_message: last ? last.text.slice(0, 200) : '',
    last_direction: last?.direction ?? '',
    started_at: doc.started_at ? doc.started_at.toISOString() : null,
    updated_at: doc.updated_at ? doc.updated_at.toISOString() : null,
    finished_at: doc.finished_at ? doc.finished_at.toISOString() : null,
  };
};

export async function botSessionsTable(provider: WhatsappProvider, input?: TableQueryInput | null) {
  const { docs, total, page, page_size } = await runTableQuery<IAutomationRun>(
    AutomationRunModel,
    providerFilter(provider),
    input,
    SESSION_TABLE,
    { projection: { graph: 0, variables: 0, steps: 0 } }
  );
  return { rows: docs.map(toSessionRow), total, page, page_size };
}

/** The MCP tools that build, run or connect WhatsApp bots, by their generated names. */
export const BOT_TOOL_PATTERN =
  /automation|whatsapp_bot|aisensy_number|wa_(?:accounts|add_account|connect|pairing_code|disconnect|cancel_linking|qr|status|engines)\b/;

const MCP_TABLE: TableEntityConfig = {
  searchFields: ['tool', 'user_email', 'reason', 'error_message'],
  sortFields: { created_at: 'created_at', tool: 'tool', duration_ms: 'duration_ms', status: 'status' },
  filterFields: {
    status: { type: 'enum' },
    risk: { type: 'enum' },
    tool: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

const toMcpRow = (doc: IMcpToolCall) => ({
  id: String(doc._id),
  tool: doc.tool,
  status: doc.status,
  risk: doc.risk,
  endpoint: doc.endpoint,
  client_name: doc.client_name,
  user_email: doc.user_email ?? '',
  reason: doc.reason ?? '',
  args_preview: doc.args_preview,
  error_message: doc.error_message ?? '',
  duration_ms: doc.duration_ms,
  created_at: doc.created_at.toISOString(),
});

export async function botMcpCallsTable(input?: TableQueryInput | null) {
  const { docs, total, page, page_size } = await runTableQuery<IMcpToolCall>(
    McpToolCallModel,
    { tool: { $regex: BOT_TOOL_PATTERN.source } },
    input,
    MCP_TABLE
  );
  return { rows: docs.map(toMcpRow), total, page, page_size };
}
