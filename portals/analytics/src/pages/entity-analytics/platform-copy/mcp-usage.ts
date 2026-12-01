import type { PageCopy } from './types';

/** MCP connectors. Areas, connectors, AI apps, tools and error codes are named by the data. */
export const MCP_USAGE_COPY: PageCopy = {
  kpis: {
    mcp_calls: { title: 'analytics.kpi.mcpCalls', hint: 'analytics.kpi.mcpCallsHint' },
    mcp_people: { title: 'analytics.kpi.mcpPeople', hint: 'analytics.kpi.mcpPeopleHint' },
    mcp_tools_used: { title: 'analytics.kpi.mcpToolsUsed', hint: 'analytics.kpi.mcpToolsUsedHint' },
    mcp_success_rate: { title: 'analytics.kpi.mcpSuccessRate', hint: 'analytics.kpi.mcpSuccessRateHint' },
    mcp_failed: { title: 'analytics.kpi.mcpFailed', hint: 'analytics.kpi.mcpFailedHint' },
    mcp_refused: { title: 'analytics.kpi.mcpRefused', hint: 'analytics.kpi.mcpRefusedHint' },
    mcp_response_time: { title: 'analytics.kpi.mcpResponseTime', hint: 'analytics.kpi.mcpResponseTimeHint' },
    mcp_writes: { title: 'analytics.kpi.mcpWrites', hint: 'analytics.kpi.mcpWritesHint' },
    mcp_destructive: { title: 'analytics.kpi.mcpDestructive', hint: 'analytics.kpi.mcpDestructiveHint' },
    mcp_flagged: { title: 'analytics.kpi.mcpFlagged', hint: 'analytics.kpi.mcpFlaggedHint' },
    mcp_connections: { title: 'analytics.kpi.mcpConnections', hint: 'analytics.kpi.mcpConnectionsHint' },
    mcp_new_connections: { title: 'analytics.kpi.mcpNewConnections', hint: 'analytics.kpi.mcpNewConnectionsHint' },
  },
  trends: {
    mcp_results: { title: 'analytics.trend.mcpResults', hint: 'analytics.trend.mcpResultsHint' },
    mcp_changes: { title: 'analytics.trend.mcpChanges', hint: 'analytics.trend.mcpChangesHint' },
    mcp_response_time: { title: 'analytics.trend.mcpResponseTime', hint: 'analytics.trend.mcpResponseTimeHint' },
  },
  series: {
    mcp_ok: 'analytics.series.mcpOk',
  },
  breakdowns: {
    mcp_by_status: 'analytics.breakdown.mcpByStatus',
    mcp_by_risk: 'analytics.breakdown.mcpByRisk',
    mcp_by_category: 'analytics.breakdown.mcpByCategory',
    mcp_by_connector: 'analytics.breakdown.mcpByConnector',
    mcp_by_client: 'analytics.breakdown.mcpByClient',
    mcp_errors: 'analytics.breakdown.mcpErrors',
  },
  slices: {
    mcp_by_status: {
      OK: 'analytics.slice.mcpOk',
      ERROR: 'analytics.slice.mcpError',
      INVALID: 'analytics.slice.mcpInvalid',
      DENIED: 'analytics.slice.mcpDenied',
      BLOCKED: 'analytics.slice.mcpBlocked',
    },
    mcp_by_risk: {
      READ: 'analytics.slice.mcpRead',
      WRITE: 'analytics.slice.mcpWrite',
      DESTRUCTIVE: 'analytics.slice.mcpDestructive',
      UNKNOWN: 'analytics.slice.mcpUnknown',
    },
    mcp_by_category: {
      unknown: 'analytics.slice.mcpUnknown',
    },
    mcp_by_connector: {
      gateway: 'analytics.slice.mcpGateway',
    },
  },
  leaderboards: {
    mcp_top_tools: {
      title: 'analytics.leaderboard.mcpTopTools',
      hint: 'analytics.leaderboard.mcpTopToolsHint',
      name: 'analytics.leaderboard.mcpTool',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    mcp_tool_calls: 'analytics.leaderboard.mcpToolCalls',
    mcp_tool_people: 'analytics.leaderboard.mcpToolPeople',
    mcp_tool_failed: 'analytics.leaderboard.mcpToolFailed',
    mcp_tool_refused: 'analytics.leaderboard.mcpToolRefused',
    mcp_tool_success: 'analytics.leaderboard.mcpToolSuccess',
    mcp_tool_time: 'analytics.leaderboard.mcpToolTime',
  },
};
