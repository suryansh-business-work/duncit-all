import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { AiUsageCounterModel, type IAiUsageCounter } from './aiLimits.model';
import { periodKey, periodStart } from './aiLimits.period';
import type { AiAttribution } from './aiLimits.attribution';
import type { AiLimitPeriod, AiLimitScope } from './aiLimits.types';

/** One thing a call counts against. */
export interface CounterTarget {
  scope: AiLimitScope;
  key: string;
}

/** Everything one call counts against: its person (when known), its channel and its app. */
export function targetsOf(who: Pick<AiAttribution, 'user_id' | 'channel' | 'app'>): CounterTarget[] {
  return [
    ...(who.user_id ? [{ scope: 'USER' as const, key: who.user_id }] : []),
    { scope: 'CHANNEL' as const, key: who.channel },
    { scope: 'APP' as const, key: who.app },
  ];
}

export const targetId = (target: CounterTarget): string => `${target.scope}:${target.key}`;

export interface UsageDelta {
  cost_usd: number;
  tokens: number;
}

/**
 * Add one finished call to everything it counts against. Atomic per counter, so
 * two calls ending together both land.
 */
export async function addUsage(targets: readonly CounterTarget[], period: AiLimitPeriod, delta: UsageDelta): Promise<void> {
  const at = new Date();
  const key = periodKey(period, at);
  await Promise.all(
    targets.map((target) =>
      AiUsageCounterModel.updateOne(
        { scope: target.scope, key: target.key, period: key },
        { $inc: { cost_usd: delta.cost_usd, tokens: delta.tokens, calls: 1 }, $set: { last_at: at } },
        { upsert: true, setDefaultsOnInsert: true },
      ),
    ),
  );
}

/** Count one refused call against the allowance that refused it. */
export async function addBlocked(target: CounterTarget, period: AiLimitPeriod): Promise<void> {
  await AiUsageCounterModel.updateOne(
    { scope: target.scope, key: target.key, period: periodKey(period) },
    { $inc: { blocked_calls: 1 } },
    { upsert: true },
  );
}

/**
 * Claim the "used up" moment of one allowance. True for exactly one caller per
 * period, in any process — that caller sends the emails.
 */
export async function claimReached(target: CounterTarget, period: AiLimitPeriod): Promise<boolean> {
  const res = await AiUsageCounterModel.updateOne(
    { scope: target.scope, key: target.key, period: periodKey(period), reached_at: null },
    { $set: { reached_at: new Date() } },
  );
  return res.modifiedCount === 1;
}

/** Open the moment again, once more room was given: the next time it is used up is news again. */
export async function clearReached(target: CounterTarget, period: AiLimitPeriod): Promise<void> {
  await AiUsageCounterModel.updateOne(
    { scope: target.scope, key: target.key, period: periodKey(period) },
    { $set: { reached_at: null } },
  );
}

/** This period's counters of the given targets, by {@link targetId}. */
export async function countersFor(targets: readonly CounterTarget[], period: AiLimitPeriod): Promise<Map<string, IAiUsageCounter>> {
  const key = periodKey(period);
  const docs = await AiUsageCounterModel.find({ $or: targets.map(({ scope, key: k }) => ({ scope, key: k, period: key })) }).lean<IAiUsageCounter[]>();
  return new Map(docs.map((doc) => [targetId(doc), doc]));
}

const FIELD: Readonly<Record<AiLimitScope, string>> = { USER: 'user_id', CHANNEL: 'channel', APP: 'app' };

interface RebuiltRow {
  _id: string;
  cost: number;
  tokens: number;
  calls: number;
  last: Date;
}

async function rebuildScope(scope: AiLimitScope, period: string, since: Date): Promise<void> {
  const field = FIELD[scope];
  const rows = await OpenAiUsageLogModel.aggregate<RebuiltRow>([
    { $match: { created_at: { $gte: since }, status: { $ne: 'SKIPPED' }, [field]: { $nin: ['', null] } } },
    { $group: { _id: `$${field}`, cost: { $sum: '$cost_usd' }, tokens: { $sum: '$total_tokens' }, calls: { $sum: 1 }, last: { $max: '$created_at' } } },
  ]);
  if (rows.length === 0) return;
  await AiUsageCounterModel.bulkWrite(
    rows.map((row) => ({
      updateOne: {
        filter: { scope, key: row._id, period },
        // $max, so a call recorded while this runs is never taken back off.
        update: { $max: { cost_usd: row.cost, tokens: row.tokens, calls: row.calls, last_at: row.last }, $setOnInsert: { blocked_calls: 0, reached_at: null } },
        upsert: true,
      },
    })),
  );
}

/** Count the current period again from the usage log, after the period itself changed. */
export async function rebuildCounters(settings: { period: AiLimitPeriod; started_at: Date }): Promise<void> {
  const now = new Date();
  const start = periodStart(settings.period, now);
  const since = settings.started_at > start ? settings.started_at : start;
  const key = periodKey(settings.period, now);
  await Promise.all((['USER', 'CHANNEL', 'APP'] as const).map((scope) => rebuildScope(scope, key, since)));
}
