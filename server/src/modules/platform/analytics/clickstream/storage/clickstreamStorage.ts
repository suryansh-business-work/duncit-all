import os from 'node:os';
import type { AnalyticsCollection } from '../data/analyticsCollection';
import { ttlCache } from '@utils/ttlCache';
import { AppEventModel } from '../../appEvent.model';
import { AppSessionModel } from '../../appSession.model';
import { clickstreamEnvironment } from '../clickstream.features';
import { getConfigState } from '../config/clickstreamConfig.store';
import { CLICKSTREAM_DATA_TYPES } from '../data/clickstreamDataTypes';
import { HeatmapCellModel, ScrollDepthCellModel } from '../heatmap/clickstreamHeatmap.model';
import { RecordingModel, ReplayChunkModel } from '../replay/clickstreamReplay.model';
import { ClickstreamIngestStatModel, ClickstreamRuntimeModel } from '../runtime/clickstreamRuntime.model';

/**
 * The storage dashboard (spec §13): what the clickstream holds, by kind,
 * platform and day; how fast it grows and what a month from now looks like;
 * what retention would free today; and the server's own CPU and memory. Sizes
 * come from Mongo's own collection statistics and the stored file sizes —
 * measured, not guessed — and are cached for five minutes.
 */

const CACHE_MS = 5 * 60_000;
const DAY_MS = 24 * 3_600_000;
const MB = 1_048_576;

interface CollectionStats {
  count: number;
  size: number;
  storage: number;
  indexes: number;
  avg: number;
}

const statsCache = ttlCache<CollectionStats>(CACHE_MS, 20);

export function collectionStats(model: AnalyticsCollection): Promise<CollectionStats> {
  return statsCache.get(model.collection.collectionName, async () => {
    const [row] = await model.aggregate<{ storageStats?: { count?: number; size?: number; storageSize?: number; totalIndexSize?: number; avgObjSize?: number } }>([
      { $collStats: { storageStats: {} } },
    ]);
    const stats = row?.storageStats ?? {};
    return { count: stats.count ?? 0, size: stats.size ?? 0, storage: stats.storageSize ?? 0, indexes: stats.totalIndexSize ?? 0, avg: stats.avgObjSize ?? 0 };
  });
}

export async function avgDocBytes(model: AnalyticsCollection): Promise<number> {
  return Math.round((await collectionStats(model)).avg);
}

const sumBytes = async (model: typeof ReplayChunkModel | typeof RecordingModel, match: Record<string, unknown> = {}) => {
  const [row] = await (model as typeof ReplayChunkModel).aggregate<{ bytes: number; files: number }>([{ $match: match }, { $group: { _id: null, bytes: { $sum: '$bytes' }, files: { $sum: 1 } } }]);
  return { bytes: row?.bytes ?? 0, files: row?.files ?? 0 };
};

async function eventBytesByClass(avg: number) {
  const rows = await AppEventModel.aggregate<{ _id: string | null; count: number }>([
    { $match: { data_class: { $exists: true } } },
    { $group: { _id: '$data_class', count: { $sum: 1 } } },
  ]).allowDiskUse(true);
  const total = (await collectionStats(AppEventModel)).count;
  const classified = rows.reduce((sum, row) => sum + row.count, 0);
  const byClass = new Map(rows.map((row) => [row._id ?? 'BASIC', row.count]));
  byClass.set('BASIC', (byClass.get('BASIC') ?? 0) + Math.max(0, total - classified));
  return [...byClass.entries()].map(([key, count]) => ({ key, count, bytes: count * avg }));
}

/** What retention would delete right now, per data type, in rows and bytes. */
async function recoverable(retention: Record<string, number>) {
  const now = Date.now();
  const out = [];
  for (const type of CLICKSTREAM_DATA_TYPES) {
    const days = retention[type.retention];
    if (!days) continue;
    const cutoff = new Date(now - days * DAY_MS);
    const time = type.time.kind === 'YMD' ? { [type.time.field]: { $lt: cutoff.toISOString().slice(0, 10) } } : { [type.time.field]: { $lt: cutoff } };
    const match = { $and: [type.base, time] };
    if (type.files) {
      const sum = await sumBytes(type.model as typeof ReplayChunkModel, match);
      out.push({ data_type: type.key, rows: sum.files, bytes: sum.bytes });
    } else {
      const rows = await type.model.countDocuments(match);
      out.push({ data_type: type.key, rows, bytes: type.unset ? 0 : rows * (await avgDocBytes(type.model)) });
    }
  }
  return out;
}

const overviewCache = ttlCache<Awaited<ReturnType<typeof computeOverview>>>(CACHE_MS, 1);

async function computeOverview() {
  const [events, sessions, cells, scroll, replays, snapshots, recordings, state] = await Promise.all([
    collectionStats(AppEventModel),
    collectionStats(AppSessionModel),
    collectionStats(HeatmapCellModel),
    collectionStats(ScrollDepthCellModel),
    sumBytes(ReplayChunkModel, { kind: 'DOM' }),
    sumBytes(ReplayChunkModel, { kind: { $in: ['UI_STATE', 'SNAPSHOT'] } }),
    sumBytes(RecordingModel),
    getConfigState(),
  ]);
  const byClass = await eventBytesByClass(events.avg);
  const classBytes = (key: string) => byClass.find((row) => row.key === key)?.bytes ?? 0;
  const total = events.storage + events.indexes + sessions.storage + cells.storage + scroll.storage + replays.bytes + snapshots.bytes + recordings.bytes;
  return {
    environment: clickstreamEnvironment(),
    total_bytes: total,
    raw_event_bytes: classBytes('RAW') + classBytes('BASIC'),
    session_metadata_bytes: sessions.storage,
    session_replay_bytes: replays.bytes,
    screen_recording_bytes: recordings.bytes,
    ui_snapshot_bytes: snapshots.bytes,
    heatmap_bytes: cells.storage + scroll.storage,
    error_log_bytes: classBytes('ERROR'),
    performance_bytes: classBytes('PERFORMANCE'),
    aggregated_bytes: cells.storage + scroll.storage,
    index_bytes: events.indexes,
    events: events.count,
    sessions: sessions.count,
    by_feature: byClass.map((row) => ({ key: row.key, count: row.count, bytes: row.bytes })),
    files: replays.files + snapshots.files + recordings.files,
    quota_bytes: state.quotas.max_storage_mb * MB,
    usage_share: state.quotas.max_storage_mb > 0 ? total / (state.quotas.max_storage_mb * MB) : 0,
    recoverable: await recoverable(state.retention),
  };
}

export const storageOverview = () => overviewCache.get('overview', computeOverview);

/** Drops the cached overview, after something freed space. */
export const forgetStorageOverview = () => overviewCache.forget('overview');

/** Growth from the ingestion counters: stored events and bytes per day, by platform, and a month's forecast. */
export async function storageGrowth(days = 30) {
  const span = Math.min(Math.max(days, 7), 365);
  const since = new Date(Date.now() - (span - 1) * DAY_MS).toISOString().slice(0, 10);
  const [rows, events, replayDaily, sessions] = await Promise.all([
    ClickstreamIngestStatModel.find({ date: { $gte: since } }).lean(),
    collectionStats(AppEventModel),
    ReplayChunkModel.aggregate<{ _id: string; bytes: number }>([
      { $match: { created_at: { $gte: new Date(Date.now() - span * DAY_MS) } } },
      { $group: { _id: { $dateToString: { date: '$created_at', format: '%Y-%m-%d' } }, bytes: { $sum: '$bytes' } } },
    ]),
    collectionStats(AppSessionModel),
  ]);
  const daily = new Map<string, { stored: number; received: number; dropped: number }>();
  const byPlatform = new Map<string, number>();
  for (const row of rows) {
    const day = daily.get(row.date) ?? { stored: 0, received: 0, dropped: 0 };
    const dropped = Object.values(row.dropped ?? {}).reduce((sum, count) => sum + Number(count), 0);
    daily.set(row.date, { stored: day.stored + row.stored, received: day.received + row.received, dropped: day.dropped + dropped });
    byPlatform.set(row.platform, (byPlatform.get(row.platform) ?? 0) + row.stored);
  }
  const replayBy = new Map(replayDaily.map((row) => [row._id, row.bytes]));
  const series = [...daily.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, day]) => ({
    date, stored: day.stored, received: day.received, dropped: day.dropped, bytes: day.stored * events.avg + (replayBy.get(date) ?? 0),
  }));
  const last7 = series.slice(-7);
  const dailyBytes = last7.length ? last7.reduce((sum, day) => sum + day.bytes, 0) / last7.length : 0;
  const users = await AppEventModel.aggregate<{ n: number }>([
    { $match: { occurred_at: { $gte: new Date(Date.now() - 30 * DAY_MS) } } },
    { $group: { _id: { $ifNull: ['$user_id', '$device_id'] } } },
    { $count: 'n' },
  ]).allowDiskUse(true);
  return {
    days: span,
    series,
    by_platform: [...byPlatform.entries()].map(([key, count]) => ({ key, count })),
    daily_growth_bytes: Math.round(dailyBytes),
    weekly_growth_bytes: Math.round(dailyBytes * 7),
    monthly_forecast_bytes: Math.round(dailyBytes * 30),
    avg_bytes_per_session: sessions.count > 0 ? Math.round((events.size + (await sumBytes(ReplayChunkModel)).bytes) / sessions.count) : 0,
    avg_events_per_user: users[0]?.n ? Math.round(events.count / users[0].n) : 0,
    dropped_events: series.reduce((sum, day) => sum + day.dropped, 0),
  };
}

/** The server process and host right now, with the ingestion rate of the last hour. */
export async function resourceUsage() {
  const [lastHour, runtime] = await Promise.all([
    AppEventModel.countDocuments({ occurred_at: { $gte: new Date(Date.now() - 3_600_000) } }),
    ClickstreamRuntimeModel.findOne({ environment: clickstreamEnvironment() }).lean(),
  ]);
  const memory = process.memoryUsage();
  const cpus = os.cpus().length || 1;
  return {
    cpu_load_pct: Math.round((os.loadavg()[0] / cpus) * 100),
    memory_used_pct: Math.round(((os.totalmem() - os.freemem()) / os.totalmem()) * 100),
    process_rss_mb: Math.round(memory.rss / MB),
    heap_used_mb: Math.round(memory.heapUsed / MB),
    ingestion_per_minute: Math.round(lastHour / 60),
    // Ingestion writes each batch as it arrives: there is no backlog to report.
    processing_queue: 0,
    throttle: runtime?.throttle_level ?? 'NONE',
    throttle_reason: runtime?.throttle_reason ?? '',
    throttle_since: runtime?.throttle_since?.toISOString() ?? null,
    last_check_at: runtime?.last_check_at?.toISOString() ?? null,
  };
}
