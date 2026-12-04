import type { AuthUser } from '@context';
import { logs } from '@observability/log';
import { ttlCache } from '@utils/ttlCache';
import type { ProductEventDTO } from '../../analytics.validator';
import { AppSessionModel } from '../../appSession.model';
import { getConfigState } from '../config/clickstreamConfig.store';
import { effectiveFromState, isClickstreamPlatform, segmentsOf } from '../config/clickstreamConfig.effective';
import type { EffectiveConfig } from '../config/clickstreamConfig.resolve';
import { ClickstreamIngestStatModel, type DropReason } from '../runtime/clickstreamRuntime.model';
import { gateEvents } from './clickstreamGate';

/**
 * The Clickstream side of `recordAppEvents`: decides which events of a batch
 * may be stored (clickstreamGate.ts), and counts every batch — received,
 * stored, dropped and why, bytes — per day and platform. Those counters are
 * what Tracking Health, the storage dashboard and the daily quota read.
 *
 * Never blocks the app: a counter that cannot be written is logged, and the
 * batch is still answered.
 */

const QUOTA_CACHE_MS = 30_000;
const quotaCache = ttlCache<number>(QUOTA_CACHE_MS, 4);

export const ymdUtc = (at: Date): string => at.toISOString().slice(0, 10);

async function storedToday(now: Date): Promise<number> {
  const date = ymdUtc(now);
  return quotaCache.get(date, async () => {
    const rows = await ClickstreamIngestStatModel.find({ date }).select('stored').lean();
    return rows.reduce((sum, row) => sum + (row.stored ?? 0), 0);
  });
}

async function sessionCounts(events: readonly ProductEventDTO[]): Promise<Map<string, number>> {
  const ids = [...new Set(events.map((event) => event.session_id))];
  const rows = await AppSessionModel.find({ session_id: { $in: ids } }).select('session_id events').lean();
  return new Map(rows.map((row) => [row.session_id, row.events ?? 0]));
}

export interface GatedBatch {
  kept: ProductEventDTO[];
  dropped: Partial<Record<DropReason, number>>;
  effective: EffectiveConfig;
  platform: string;
}

/** The platform a batch came from; a batch from an old build that names none is the member app's web build. */
function platformOf(events: readonly ProductEventDTO[]) {
  const named = events.find((event) => event.platform)?.platform ?? 'web';
  return isClickstreamPlatform(named) ? named : 'web';
}

export async function gateBatch(args: {
  events: readonly ProductEventDTO[];
  user: Pick<AuthUser, 'id' | 'roles'> | null;
  bytes: number;
  now?: Date;
}): Promise<GatedBatch> {
  const now = args.now ?? new Date();
  const platform = platformOf(args.events);
  const appVersion = args.events.find((event) => event.app_version)?.app_version ?? '';
  const state = await getConfigState();
  const effective = effectiveFromState(state, { platform, app_version: appVersion, user_id: args.user?.id ?? null, segments: segmentsOf(args.user) }, now);
  const [counts, stored] = await Promise.all([sessionCounts(args.events), storedToday(now)]);
  const { kept, dropped } = gateEvents({
    events: args.events,
    effective,
    sessionCounts: counts,
    overQuota: stored >= state.quotas.max_daily_events,
    bytes: args.bytes,
  });
  return { kept, dropped, effective, platform };
}

/** Adds one batch to today's counters. */
export async function countBatch(args: {
  platform: string;
  received: number;
  stored: number;
  bytes: number;
  dropped: Partial<Record<DropReason, number>>;
  now?: Date;
}): Promise<void> {
  const inc: Record<string, number> = { batches: 1, received: args.received, stored: args.stored, bytes: args.bytes };
  for (const [reason, count] of Object.entries(args.dropped)) if (count) inc[`dropped.${reason}`] = count;
  const duplicates = args.received - args.stored - Object.values(args.dropped).reduce((sum, count) => sum + (count ?? 0), 0);
  if (duplicates > 0) inc['dropped.DUPLICATE'] = duplicates;
  try {
    await ClickstreamIngestStatModel.updateOne(
      { date: ymdUtc(args.now ?? new Date()), platform: args.platform },
      { $inc: inc },
      { upsert: true }
    );
  } catch (error) {
    logs.server.error('clickstream', 'countBatch', { error, msg: 'Could not update the clickstream ingestion counters' });
  }
}
