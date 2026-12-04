import { promises as fsp } from 'node:fs';
import { logs } from '@observability/log';
import { vpsPrivatePath } from '@modules/platform/upload/vpsMediaStore';
import { AppEventModel } from '../../appEvent.model';
import { AppSessionModel } from '../../appSession.model';
import { recordClickstreamAudit, SYSTEM_ACTOR } from '../audit/clickstreamAudit.recorder';
import { clickstreamEnvironment } from '../clickstream.features';
import { forgetConfigState } from '../config/clickstreamConfig.store';
import { DATA_TYPE_BY_KEY, type ClickstreamDataType } from '../data/clickstreamDataTypes';
import { cleanupType } from '../data/clickstreamRetention';
import { ReplayChunkModel } from '../replay/clickstreamReplay.model';
import { ClickstreamIngestStatModel, ClickstreamRuntimeModel, type ThrottleLevel } from '../runtime/clickstreamRuntime.model';
import { forgetStorageOverview, resourceUsage, storageOverview } from '../storage/clickstreamStorage';
import { emptyResult, type JobContext, type JobResult } from './clickstreamJobs.types';

/** The resource jobs: watch the thresholds, pause low-priority collection, free room when allowed. */

const MB = 1_048_576;

interface Reading {
  key: string;
  share: number;
}

/** Each limit as a share of its quota: storage, today's events, today's bandwidth, CPU, memory. */
async function readings(ctx: JobContext): Promise<Reading[]> {
  const { quotas } = ctx.config;
  const today = ctx.now.toISOString().slice(0, 10);
  const [storage, usage, stats] = await Promise.all([storageOverview(), resourceUsage(), ClickstreamIngestStatModel.find({ date: today }).lean()]);
  const stored = stats.reduce((sum, row) => sum + row.stored, 0);
  const bytes = stats.reduce((sum, row) => sum + row.bytes, 0);
  return [
    { key: 'storage', share: storage.usage_share },
    { key: 'daily_events', share: quotas.max_daily_events > 0 ? stored / quotas.max_daily_events : 0 },
    { key: 'bandwidth', share: quotas.max_bandwidth_mb_day > 0 ? bytes / (quotas.max_bandwidth_mb_day * MB) : 0 },
    { key: 'cpu', share: usage.cpu_load_pct / Math.max(1, quotas.max_cpu_pct) },
    { key: 'memory', share: usage.memory_used_pct / Math.max(1, quotas.max_memory_pct) },
  ];
}

export function levelOf(values: readonly Reading[], warningPct: number, criticalPct: number): { level: ThrottleLevel; over: Reading[] } {
  const critical = values.filter((value) => value.share * 100 >= criticalPct);
  if (critical.length > 0) return { level: 'CRITICAL', over: critical };
  const warning = values.filter((value) => value.share * 100 >= warningPct);
  return warning.length > 0 ? { level: 'WARNING', over: warning } : { level: 'NONE', over: [] };
}

/**
 * Storage threshold monitoring: sets the throttle that pauses verbose events
 * and capture (WARNING) or everything but essential events (CRITICAL), and
 * lifts it once every reading is back under the warning level. A change is
 * logged and written to the audit log, so the people running it are told.
 */
export async function storageThresholdMonitoring(ctx: JobContext): Promise<JobResult> {
  const values = await readings(ctx);
  const { level, over } = levelOf(values, ctx.config.quotas.warning_pct, ctx.config.quotas.critical_pct);
  const environment = clickstreamEnvironment();
  const current = await ClickstreamRuntimeModel.findOne({ environment }).lean();
  const changed = (current?.throttle_level ?? 'NONE') !== level;
  const reason = over.map((value) => `${value.key} at ${Math.round(value.share * 100)}%`).join(', ');
  if (!ctx.dryRun) {
    await ClickstreamRuntimeModel.updateOne(
      { environment },
      { $set: { throttle_level: level, throttle_reason: reason, last_check_at: ctx.now, ...(changed ? { throttle_since: level === 'NONE' ? null : ctx.now } : {}) } },
      { upsert: true }
    );
    if (changed) {
      forgetConfigState();
      const message = level === 'NONE' ? 'Resources are back under their limits: low-priority collection resumed' : `Low-priority collection paused (${level}): ${reason}`;
      if (level === 'CRITICAL') logs.server.error('clickstream', 'throttle', { level, reason, msg: message });
      else logs.server.warn('clickstream', 'throttle', { level, reason, msg: message });
      await recordClickstreamAudit({ category: 'SCHEDULER', action: 'throttleChanged', actor: SYSTEM_ACTOR, message, after: { level, reason } });
    }
  }
  return { ...emptyResult({ level, changed, readings: values.map((value) => ({ key: value.key, pct: Math.round(value.share * 100) })) }), processed: values.length };
}

/** What gives way first when storage is over its critical level: pixels, then structure, then raw events. */
const SHED_ORDER = ['screen_recordings', 'ui_snapshots', 'session_replays', 'raw_clickstream'] as const;

/**
 * Storage quota enforcement: only while Threshold-Based Cleanup is on, and only
 * over the critical level — deletes the oldest half of each type's retention
 * window, in SHED_ORDER, until storage is back under the warning level.
 * Essential and basic events are never shed.
 */
export async function storageQuotaEnforcement(ctx: JobContext): Promise<JobResult> {
  const result = emptyResult();
  let overview = await storageOverview();
  if (overview.usage_share * 100 < ctx.config.quotas.critical_pct) return { ...result, details: { usage_pct: Math.round(overview.usage_share * 100), shed: [] } };
  const shed = [];
  for (const key of SHED_ORDER) {
    if (overview.usage_share * 100 < ctx.config.quotas.warning_pct) break;
    const type = DATA_TYPE_BY_KEY.get(key) as ClickstreamDataType;
    const days = Math.max(1, Math.floor((ctx.config.retention[type.retention] ?? 2) / 2));
    const cleaned = await cleanupType(type, days, ctx, ctx.now);
    shed.push(cleaned);
    result.processed += cleaned.matched;
    result.deleted += cleaned.removed;
    result.bytes_recovered += cleaned.bytes;
    forgetStorageOverview();
    overview = await storageOverview();
  }
  result.details = { usage_pct: Math.round(overview.usage_share * 100), shed };
  if (!ctx.dryRun && shed.length > 0) {
    await recordClickstreamAudit({ category: 'DELETION', action: 'storageQuotaEnforcement', actor: SYSTEM_ACTOR, message: `Freed ${result.bytes_recovered} bytes over the storage quota`, after: { shed } });
  }
  return result;
}

const SAMPLE = 100;

/** Data consistency validation: checks that rows, files and rollups agree; reports, never repairs silently. */
export async function dataConsistencyValidation(ctx: JobContext): Promise<JobResult> {
  const since = new Date(ctx.now.getTime() - 24 * 3_600_000);
  const [unclassified, chunks, sessions] = await Promise.all([
    AppEventModel.countDocuments({ created_at: { $gte: since }, data_class: { $exists: false }, event_name: { $ne: '' } }),
    ReplayChunkModel.find().sort({ _id: -1 }).limit(SAMPLE).select('file').lean(),
    AppSessionModel.find({ started_at: { $gte: since } }).sort({ _id: -1 }).limit(SAMPLE).select('session_id events').lean(),
  ]);
  const missingFiles = (
    await Promise.all(chunks.map(async (chunk) => {
      const file = vpsPrivatePath(chunk.file);
      return file ? fsp.stat(file).then(() => false, () => true) : true;
    }))
  ).filter(Boolean).length;
  const counts = await AppEventModel.aggregate<{ _id: string; n: number }>([
    { $match: { session_id: { $in: sessions.map((session) => session.session_id) } } },
    { $group: { _id: '$session_id', n: { $sum: 1 } } },
  ]);
  const byId = new Map(counts.map((row) => [row._id, row.n]));
  const mismatched = sessions.filter((session) => (byId.get(session.session_id) ?? 0) !== session.events).length;
  const findings = { unclassified_events_24h: unclassified, replay_chunks_checked: chunks.length, replay_files_missing: missingFiles, sessions_checked: sessions.length, session_counter_mismatches: mismatched };
  const problems = Number(unclassified > 0) + Number(missingFiles > 0) + Number(mismatched > 0);
  if (problems > 0) logs.server.warn('clickstream', 'consistency', { ...findings, msg: 'Clickstream data consistency check found differences' });
  return { processed: chunks.length + sessions.length, deleted: 0, failed: problems, bytes_recovered: 0, details: findings };
}
