import { formatDateTime } from '@duncit/app-settings';
import type { DuncitColumn, Translate } from '@duncit/table';
import { optionsOf, wordsOf, type CodeKeys } from '../codeWords';
import type { McpCallRow } from '../queries';

/** How a call ended (the MCP call log's statuses). */
const STATUS_KEYS: CodeKeys = {
  OK: 'agents.whatsappBots.mcp.status.OK',
  ERROR: 'agents.whatsappBots.mcp.status.ERROR',
  DENIED: 'agents.whatsappBots.mcp.status.DENIED',
  BLOCKED: 'agents.whatsappBots.mcp.status.BLOCKED',
  INVALID: 'agents.whatsappBots.mcp.status.INVALID',
};
/** What a tool may do (the catalogue's ToolRisk). */
const RISK_KEYS: CodeKeys = {
  READ: 'agents.whatsappBots.mcp.risk.READ',
  WRITE: 'agents.whatsappBots.mcp.risk.WRITE',
  DESTRUCTIVE: 'agents.whatsappBots.mcp.risk.DESTRUCTIVE',
};

/** One MCP call a row: the tool, how it ended, its risk, who and from where, why, what it was given, and how long it took. */
export const mcpColumns = (t: Translate): DuncitColumn<McpCallRow>[] => [
  { field: 'created_at', headerName: t('agents.whatsappBots.mcp.col.when'), width: 170, type: 'date', valueGetter: (row) => formatDateTime(row.created_at) },
  { field: 'tool', headerName: t('agents.whatsappBots.mcp.col.tool'), width: 220, type: 'text' },
  { field: 'status', headerName: t('agents.whatsappBots.mcp.col.status'), width: 120, type: 'enum', options: optionsOf(STATUS_KEYS, t), valueGetter: (row) => wordsOf(STATUS_KEYS, row.status, t) },
  { field: 'risk', headerName: t('agents.whatsappBots.mcp.col.risk'), width: 130, type: 'enum', options: optionsOf(RISK_KEYS, t), sortable: false, valueGetter: (row) => wordsOf(RISK_KEYS, row.risk, t) },
  { field: 'user_email', headerName: t('agents.whatsappBots.mcp.col.who'), width: 200, type: 'text', sortable: false, filterable: false },
  { field: 'client_name', headerName: t('agents.whatsappBots.mcp.col.client'), width: 150, type: 'text', sortable: false, filterable: false },
  { field: 'reason', headerName: t('agents.whatsappBots.mcp.col.reason'), width: 220, type: 'text', sortable: false, filterable: false },
  { field: 'args_preview', headerName: t('agents.whatsappBots.mcp.col.args'), flex: 1, minWidth: 220, type: 'text', sortable: false, filterable: false },
  { field: 'error_message', headerName: t('agents.whatsappBots.mcp.col.error'), width: 220, type: 'text', sortable: false, filterable: false },
  {
    field: 'duration_ms',
    headerName: t('agents.whatsappBots.mcp.col.duration'),
    width: 120,
    type: 'text',
    filterable: false,
    valueGetter: (row) => t('agents.whatsappBots.mcp.durationValue', { vars: { ms: row.duration_ms } }),
  },
];
