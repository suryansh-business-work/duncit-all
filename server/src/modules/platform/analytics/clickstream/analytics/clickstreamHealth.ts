import { AppEventModel } from '../../appEvent.model';
import { CLICKSTREAM_PLATFORMS } from '../clickstream.features';
import { effectiveFromState } from '../config/clickstreamConfig.effective';
import { getConfigState } from '../config/clickstreamConfig.store';
import { ClickstreamIngestStatModel } from '../runtime/clickstreamRuntime.model';

/**
 * Tracking Health: is every app sending, is the server keeping what it sends,
 * and why it drops what it drops. Read from the per-day ingestion counters
 * (cheap) and the newest event of each platform.
 */

const DAY_MS = 24 * 3_600_000;
const ymd = (at: Date) => at.toISOString().slice(0, 10);

type PlatformStatus = 'OK' | 'QUIET' | 'DISABLED';

function statusOf(enabled: boolean, quiet: boolean): PlatformStatus {
  if (!enabled) return 'DISABLED';
  return quiet ? 'QUIET' : 'OK';
}

async function lastEventAt(platform: string): Promise<Date | null> {
  const row = await AppEventModel.findOne({ platform, occurred_at: { $gte: new Date(Date.now() - 30 * DAY_MS) } })
    .sort({ occurred_at: -1 })
    .select('occurred_at')
    .lean();
  return row?.occurred_at ?? null;
}

export async function trackingHealth(days = 7) {
  const span = Math.min(Math.max(days, 1), 90);
  const now = new Date();
  const since = ymd(new Date(now.getTime() - (span - 1) * DAY_MS));
  const [stats, state, versions] = await Promise.all([
    ClickstreamIngestStatModel.find({ date: { $gte: since } }).lean(),
    getConfigState(),
    AppEventModel.aggregate<{ _id: { platform: string; app: string; config: number | null; schema: number | null }; count: number }>([
      { $match: { occurred_at: { $gte: new Date(now.getTime() - DAY_MS) } } },
      { $group: { _id: { platform: '$platform', app: '$app_version', config: '$micro.config_version', schema: '$micro.schema_version' }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 100 },
    ]),
  ]);
  const platforms = await Promise.all(
    CLICKSTREAM_PLATFORMS.map(async (platform) => {
      const rows = stats.filter((row) => row.platform === platform);
      const dropped: Record<string, number> = {};
      for (const row of rows) for (const [reason, count] of Object.entries(row.dropped ?? {})) dropped[reason] = (dropped[reason] ?? 0) + Number(count);
      const enabled = effectiveFromState(state, { platform, app_version: '', user_id: null, segments: ['anonymous'] }, now).enabled;
      const last = await lastEventAt(platform);
      const quiet = !last || now.getTime() - last.getTime() > DAY_MS;
      const status = statusOf(enabled, quiet);
      return {
        platform,
        status,
        enabled,
        last_event_at: last?.toISOString() ?? null,
        batches: rows.reduce((sum, row) => sum + row.batches, 0),
        received: rows.reduce((sum, row) => sum + row.received, 0),
        stored: rows.reduce((sum, row) => sum + row.stored, 0),
        bytes: rows.reduce((sum, row) => sum + row.bytes, 0),
        dropped: Object.entries(dropped).map(([key, count]) => ({ key, count })),
      };
    })
  );
  return {
    days: span,
    config_version: state.version,
    killed: state.killed,
    throttle: state.throttle,
    platforms,
    versions_last_24h: versions.map((row) => ({
      platform: row._id.platform,
      app_version: row._id.app,
      config_version: row._id.config,
      schema_version: row._id.schema,
      events: row.count,
    })),
  };
}
