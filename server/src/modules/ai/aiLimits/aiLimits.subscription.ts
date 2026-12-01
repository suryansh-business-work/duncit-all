import { Types, type PipelineStage } from 'mongoose';
import { getAppTimeZone } from '@utils/app-time';
import { dayKeys, fillDays } from '@modules/ai/aiFeature/aiFeature.dashboard';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { McpToolCallModel } from '@microservices/mcp/usage/usage.model';
import { round6 } from './aiLimits.allowance';
import { peopleById } from './aiLimits.rows';
import { reportDays } from './aiLimits.report';
import { MCP_APP } from './aiLimits.types';

/**
 * AI work that ran on a person's OWN subscription: they connected Claude,
 * ChatGPT or another AI app to Duncit through MCP and it did the thinking
 * there. Duncit pays nothing for that conversation and no limit applies to it.
 *
 * A call made by such an app has a connection behind it; Ask Duncit and Duncit
 * Intel run the same tools in-house without one, on Duncit's own tokens, and
 * are counted with everything else. The sizes are estimates of what passed
 * through our tools (about four characters each), never the whole conversation.
 *
 * Some tools make an AI call of Duncit's own; what those cost is reported
 * beside the calls, because "free" must mean free.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const TOP = 50;

const EXTERNAL = { connection_id: { $ne: null } } as const;
const ESTIMATE = { $add: ['$input_tokens', '$output_tokens'] };

interface TotalsRow {
  calls: number;
  people: number;
  tokens: number;
}

const totalsStages: PipelineStage.FacetPipelineStage[] = [
  { $group: { _id: null, calls: { $sum: 1 }, tokens: { $sum: ESTIMATE }, people: { $addToSet: '$user_id' } } },
  { $project: { calls: 1, tokens: 1, people: { $size: '$people' } } },
];

/** What Duncit itself paid for AI calls made by tools those apps ran. */
async function duncitCost(since: Date): Promise<number> {
  const [row] = await OpenAiUsageLogModel.aggregate<{ cost: number }>([
    { $match: { app: MCP_APP, created_at: { $gte: since } } },
    { $group: { _id: null, cost: { $sum: '$cost_usd' } } },
  ]);
  return round6(row?.cost ?? 0);
}

/** The headline: calls, people and estimated size, and what it cost us. */
export async function subscriptionTotals(since: Date) {
  const [[row], cost] = await Promise.all([
    McpToolCallModel.aggregate<TotalsRow>([{ $match: { ...EXTERNAL, created_at: { $gte: since } } }, ...totalsStages]),
    duncitCost(since),
  ]);
  return { calls: row?.calls ?? 0, people: row?.people ?? 0, estimated_tokens: row?.tokens ?? 0, duncit_cost_usd: cost };
}

/** How many calls one person's own AI apps made. */
export async function subscriptionCallsOf(userId: string, since: Date): Promise<{ calls: number; estimated_tokens: number }> {
  if (!Types.ObjectId.isValid(userId)) return { calls: 0, estimated_tokens: 0 };
  const [row] = await McpToolCallModel.aggregate<TotalsRow>([
    { $match: { ...EXTERNAL, user_id: new Types.ObjectId(userId), created_at: { $gte: since } } },
    ...totalsStages,
  ]);
  return { calls: row?.calls ?? 0, estimated_tokens: row?.tokens ?? 0 };
}

interface PersonBucket {
  _id: { user: Types.ObjectId; client: string };
  calls: number;
  errors: number;
  tokens: number;
  tools: number;
  last: Date;
}

interface NamedBucket {
  _id: string;
  calls: number;
  tokens: number;
}

interface Facets {
  totals: TotalsRow[];
  people: PersonBucket[];
  clients: NamedBucket[];
  areas: NamedBucket[];
  days: NamedBucket[];
}

const named = (field: string): PipelineStage.FacetPipelineStage[] => [
  { $group: { _id: field, calls: { $sum: 1 }, tokens: { $sum: ESTIMATE } } },
  { $sort: { calls: -1 } },
  { $limit: TOP },
];

const toNamed = (bucket: NamedBucket) => ({ key: bucket._id, name: bucket._id, calls: bucket.calls, estimated_tokens: bucket.tokens });

export async function subscriptionReport(rangeDays?: number | null) {
  const now = new Date();
  const days = reportDays(rangeDays);
  const since = new Date(now.getTime() - days * DAY_MS);
  const zone = getAppTimeZone();
  const [[found], cost] = await Promise.all([
    McpToolCallModel.aggregate<Facets>([
      { $match: { ...EXTERNAL, created_at: { $gte: since } } },
      {
        $facet: {
          totals: totalsStages,
          people: [
            {
              $group: {
                _id: { user: '$user_id', client: '$client_name' },
                calls: { $sum: 1 },
                errors: { $sum: { $cond: [{ $eq: ['$status', 'OK'] }, 0, 1] } },
                tokens: { $sum: ESTIMATE },
                tools: { $addToSet: '$tool' },
                last: { $max: '$created_at' },
              },
            },
            { $addFields: { tools: { $size: '$tools' } } },
            { $sort: { calls: -1 } },
            { $limit: TOP },
          ],
          clients: named('$client_name'),
          areas: named('$category'),
          days: [{ $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at', timezone: zone } }, calls: { $sum: 1 }, tokens: { $sum: ESTIMATE } } }],
        },
      },
    ]),
    duncitCost(since),
  ]);
  const people = await peopleById(found.people.map((bucket) => bucket._id.user.toString()));
  const total = found.totals[0];
  const series = found.days.map((bucket) => ({ date: bucket._id, calls: bucket.calls, estimated_tokens: bucket.tokens }));
  return {
    range_days: days,
    calls: total?.calls ?? 0,
    people: total?.people ?? 0,
    estimated_tokens: total?.tokens ?? 0,
    duncit_cost_usd: cost,
    by_person: found.people.map((bucket) => {
      const userId = bucket._id.user.toString();
      const person = people.get(userId);
      return {
        id: `${userId}:${bucket._id.client}`,
        user_id: userId,
        name: person?.name ?? '',
        email: person?.email ?? '',
        client_name: bucket._id.client,
        calls: bucket.calls,
        failed_calls: bucket.errors,
        tools_used: bucket.tools,
        estimated_tokens: bucket.tokens,
        last_at: bucket.last.toISOString(),
      };
    }),
    by_client: found.clients.map(toNamed),
    by_area: found.areas.map(toNamed),
    series: fillDays(dayKeys(since, now, zone), series, (date) => ({ date, calls: 0, estimated_tokens: 0 })),
  };
}
