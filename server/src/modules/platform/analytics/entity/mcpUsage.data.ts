import { McpConnectionModel } from '@microservices/mcp/auth/oauth.models';
import type { ToolRisk } from '@microservices/mcp/catalog/risk';
import { McpToolCallModel, type ToolCallStatus } from '@microservices/mcp/usage/usage.model';
import { inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import {
  distinctPerPeriod,
  named,
  perDay,
  tallyOf,
  whenTrue,
  type CountRow,
  type PeriodCount,
  type PeriodDayKey,
  type Tally,
} from './aggregates';

/**
 * What the MCP analytics page reads: one row per tool call an AI app or one of
 * Duncit's own assistants made, and the connections people approved. What was
 * asked for, with which values and why is never read.
 */

/** How the MCP console groups a call that did not go through. */
const FAILED: ToolCallStatus[] = ['ERROR', 'INVALID'];
const REFUSED: ToolCallStatus[] = ['BLOCKED', 'DENIED'];
/** A call that named a tool Duncit does not have: nothing to rank. */
const NO_SUCH_TOOL = 'UNKNOWN';

const whenStatus = (statuses: readonly ToolCallStatus[]) => whenTrue({ $in: ['$status', [...statuses]] });
const whenRisk = (risk: ToolRisk) => whenTrue({ $eq: ['$risk', risk] });

export interface McpDay {
  _id: PeriodDayKey;
  calls: number;
  failed: number;
  refused: number;
  /** Summed call time, for the average. */
  ms: number;
  writes: number;
  destructive: number;
  /** Calls in which the guard saw text that reads like instructions to an AI. */
  flagged: number;
}

const loadDays = (window: AnalyticsWindow) =>
  McpToolCallModel.aggregate<McpDay>(
    perDay('created_at', window, {
      calls: { $sum: 1 },
      failed: whenStatus(FAILED),
      refused: whenStatus(REFUSED),
      ms: { $sum: '$duration_ms' },
      writes: whenRisk('WRITE'),
      destructive: whenRisk('DESTRUCTIVE'),
      flagged: whenTrue({ $gt: [{ $size: { $ifNull: ['$injection_flags', []] } }, 0] }),
    })
  );

const loadPeople = (window: AnalyticsWindow) =>
  McpToolCallModel.aggregate<PeriodCount>([
    { $match: inEitherPeriod('created_at', window) },
    ...distinctPerPeriod('$user_id', '$created_at', window),
  ]);

const loadToolsUsed = (window: AnalyticsWindow) =>
  McpToolCallModel.aggregate<PeriodCount>([
    { $match: { risk: { $ne: NO_SUCH_TOOL }, ...inEitherPeriod('created_at', window) } },
    ...distinctPerPeriod('$tool', '$created_at', window),
  ]);

export interface McpToolRow {
  _id: string;
  category: string;
  calls: number;
  people: number;
  failed: number;
  refused: number;
  ms: number;
}

interface McpMix {
  statuses: Tally[];
  risks: Tally[];
  categories: Tally[];
  clients: Tally[];
  connectors: Tally[];
  errors: Tally[];
  tools: McpToolRow[];
}

/** The period's calls by outcome, risk, area, AI app and connector, why they failed, and the ten busiest tools. */
async function loadMix(window: AnalyticsWindow): Promise<McpMix> {
  const [mix] = await McpToolCallModel.aggregate<McpMix>([
    { $match: { created_at: inRange(window.from, window.to) } },
    {
      $facet: {
        statuses: [tallyOf('$status')],
        risks: [tallyOf('$risk')],
        categories: [tallyOf('$category')],
        clients: [tallyOf('$client_name')],
        connectors: [tallyOf('$endpoint')],
        errors: [{ $match: { status: { $ne: 'OK' } } }, tallyOf(named('$error_code'))],
        tools: [
          { $match: { risk: { $ne: NO_SUCH_TOOL } } },
          {
            $group: {
              _id: '$tool',
              category: { $first: '$category' },
              calls: { $sum: 1 },
              people: { $addToSet: '$user_id' },
              failed: whenStatus(FAILED),
              refused: whenStatus(REFUSED),
              ms: { $sum: '$duration_ms' },
            },
          },
          { $set: { people: { $size: '$people' } } },
          { $sort: { calls: -1, _id: 1 } },
          { $limit: 10 },
        ],
      },
    },
  ]);
  return mix;
}

/** Connections that still work, and the ones approved per day. */
const loadConnections = (window: AnalyticsWindow) =>
  Promise.all([
    McpConnectionModel.countDocuments({ revoked_at: null, refresh_expires_at: { $gt: new Date() } }),
    McpConnectionModel.aggregate<CountRow>(perDay('created_at', window)),
  ]);

export async function loadMcpUsage(window: AnalyticsWindow) {
  const [days, people, toolsUsed, mix, [connections, approved]] = await Promise.all([
    loadDays(window),
    loadPeople(window),
    loadToolsUsed(window),
    loadMix(window),
    loadConnections(window),
  ]);
  return { days, people, toolsUsed, mix, connections, approved };
}

export type McpUsageData = Awaited<ReturnType<typeof loadMcpUsage>>;
