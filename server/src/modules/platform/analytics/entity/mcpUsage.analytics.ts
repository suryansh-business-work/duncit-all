import { MCP_CATEGORIES } from '@microservices/mcp/catalog/categories';
import { MCP_ENDPOINTS } from '@microservices/mcp/catalog/endpoints';
import type { ToolRisk } from '@microservices/mcp/catalog/risk';
import type { ToolCallStatus } from '@microservices/mcp/usage/usage.model';
import type { AnalyticsWindow } from './window';
import { consoleLink } from './links';
import { bothPeriods, countOf, splitPeriod } from './aggregates';
import { namedSlices } from './aiUsage.analytics';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  topSlices,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import { loadMcpUsage, type McpDay, type McpToolRow, type McpUsageData } from './mcpUsage.data';

/**
 * Analytics > MCP: how much AI apps (and Duncit's own assistants) do in Duncit
 * through its tools: how many calls, for how many people, how they ended, what
 * they changed, which areas and tools they use and how quick it is. Counted the
 * way the MCP console's own dashboard counts them.
 */

const PAGE = consoleLink('mcp', '/');
const ACTIVITY = consoleLink('mcp', '/activity');
const TOOLS = consoleLink('mcp', '/tools');
const CONNECTIONS = consoleLink('mcp', '/connections');
const CONNECT = consoleLink('mcp', '/connect');
const SETTINGS = consoleLink('mcp', '/settings');

const STATUSES: ToolCallStatus[] = ['OK', 'ERROR', 'INVALID', 'DENIED', 'BLOCKED'];
const RISKS: Array<ToolRisk | 'UNKNOWN'> = ['READ', 'WRITE', 'DESTRUCTIVE', 'UNKNOWN'];
const CATEGORY_NAMES = new Map<string, string>(MCP_CATEGORIES.map((row) => [row.key, row.label]));
const CONNECTOR_NAMES = new Map(MCP_ENDPOINTS.map((row) => [row.key, row.label]));

function periodFigures(data: McpUsageData, window: AnalyticsWindow) {
  const day = (valueOf: (row: McpDay) => number) => splitPeriod(data.days, window, valueOf);
  return {
    calls: day((row) => row.calls),
    failed: day((row) => row.failed),
    refused: day((row) => row.refused),
    ms: day((row) => row.ms),
    writes: day((row) => row.writes),
    destructive: day((row) => row.destructive),
    flagged: day((row) => row.flagged),
    approved: splitPeriod(data.approved, window, countOf),
    people: bothPeriods(data.people),
    tools: bothPeriods(data.toolsUsed),
  };
}

type Figures = ReturnType<typeof periodFigures>;

/** Share of the calls that went through. */
const successRate = (calls: number, failed: number, refused: number) => pct(calls - failed - refused, calls);

function mcpKpis(data: McpUsageData, figures: Figures): AnalyticsKpi[] {
  const { calls, people, tools, failed, refused, ms, writes, destructive, flagged, approved } = figures;
  const worse = { higherIsBetter: false, link: ACTIVITY };
  return [
    kpi('mcp_calls', calls.now, calls.before, { link: ACTIVITY }),
    kpi('mcp_people', people.now, people.before, { link: ACTIVITY }),
    kpi('mcp_tools_used', tools.now, tools.before, { link: TOOLS }),
    kpi(
      'mcp_success_rate',
      successRate(calls.now, failed.now, refused.now),
      successRate(calls.before, failed.before, refused.before),
      { format: 'PERCENT', link: ACTIVITY }
    ),
    kpi('mcp_failed', failed.now, failed.before, worse),
    kpi('mcp_refused', refused.now, refused.before, worse),
    kpi('mcp_response_time', mean(ms.now, calls.now), mean(ms.before, calls.before), { ...worse, format: 'DURATION' }),
    kpi('mcp_writes', writes.now, writes.before, { link: ACTIVITY }),
    kpi('mcp_destructive', destructive.now, destructive.before, worse),
    kpi('mcp_flagged', flagged.now, flagged.before, { higherIsBetter: false, link: SETTINGS }),
    kpi('mcp_connections', data.connections, null, { link: CONNECTIONS }),
    kpi('mcp_new_connections', approved.now, approved.before, { link: CONNECTIONS }),
  ];
}

function mcpTrends(figures: Figures, window: AnalyticsWindow): AnalyticsTrend[] {
  const { calls, failed, refused, ms, writes, destructive } = figures;
  const results = [
    { key: 'mcp_ok', values: calls.series.map((value, index) => value - failed.series[index] - refused.series[index]) },
    { key: 'mcp_failed', values: failed.series },
    { key: 'mcp_refused', values: refused.series },
  ];
  const changes = [
    { key: 'mcp_writes', values: writes.series },
    { key: 'mcp_destructive', values: destructive.series },
  ];
  const times = ms.series.map((value, index) => mean(value, calls.series[index]));
  return [
    trend('mcp_results', window, results, 'COUNT', ACTIVITY),
    trend('mcp_changes', window, changes, 'COUNT', ACTIVITY),
    trend('mcp_response_time', window, [{ key: 'mcp_response_time', values: times }], 'DURATION', ACTIVITY),
  ];
}

function mcpBreakdowns({ mix }: McpUsageData): AnalyticsBreakdown[] {
  return [
    breakdown('mcp_by_status', fixedSlices(STATUSES, countMap(mix.statuses)), { ordered: true, link: ACTIVITY }),
    breakdown('mcp_by_risk', fixedSlices(RISKS, countMap(mix.risks)), { ordered: true, link: ACTIVITY }),
    breakdown('mcp_by_category', topSlices(countMap(mix.categories), CATEGORY_NAMES), { link: TOOLS }),
    breakdown('mcp_by_connector', topSlices(countMap(mix.connectors), CONNECTOR_NAMES), { link: CONNECT }),
    breakdown('mcp_by_client', namedSlices(mix.clients), { link: CONNECTIONS }),
    breakdown('mcp_errors', namedSlices(mix.errors), { link: ACTIVITY }),
  ];
}

/** The tools called the most in the period, with how they ended and how quick they were. */
function toolLeaderboard(tools: readonly McpToolRow[]): AnalyticsLeaderboard {
  return {
    key: 'mcp_top_tools',
    columns: [
      { key: 'mcp_tool_calls', format: 'COUNT' },
      { key: 'mcp_tool_people', format: 'COUNT' },
      { key: 'mcp_tool_failed', format: 'COUNT' },
      { key: 'mcp_tool_refused', format: 'COUNT' },
      { key: 'mcp_tool_success', format: 'PERCENT' },
      { key: 'mcp_tool_time', format: 'DURATION' },
    ],
    rows: tools.map((row) => ({
      id: row._id,
      name: row._id,
      caption: CATEGORY_NAMES.get(row.category) ?? null,
      values: [
        row.calls,
        row.people,
        row.failed,
        row.refused,
        successRate(row.calls, row.failed, row.refused),
        mean(row.ms, row.calls),
      ],
    })),
    link: TOOLS,
  };
}

export async function mcpUsageAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const data = await loadMcpUsage(window);
  const figures = periodFigures(data, window);
  const sections: EntityAnalyticsSections = {
    kpis: mcpKpis(data, figures),
    trends: mcpTrends(figures, window),
    breakdowns: mcpBreakdowns(data),
    leaderboard: toolLeaderboard(data.mix.tools),
  };
  return linkEverything(sections, PAGE);
}
