import { deleteClickstreamBlob } from '../storage/clickstreamBlobs';
import { CLICKSTREAM_DATA_TYPES, type ClickstreamDataType } from './clickstreamDataTypes';

/**
 * Retention cleanup (spec §15): every data type loses what is older than its
 * policy — files first, then their rows; for field-level types (network
 * metadata, touch positions) the fields go and the events stay. Batched and
 * bounded by the run's deadline, so a large backlog is worked off across runs
 * instead of in one long lock; rerunning is always safe.
 */

const DAY_MS = 24 * 3_600_000;

export interface CleanupContext {
  dryRun: boolean;
  batchSize: number;
  /** Epoch ms after which the run stops between batches and leaves the rest for next time. */
  deadline: number;
  isCancelled: () => Promise<boolean>;
}

export interface TypeCleanup {
  data_type: string;
  cutoff: string;
  matched: number;
  removed: number;
  files: number;
  bytes: number;
  failed: number;
  finished: boolean;
}

function cutoffMatch(type: ClickstreamDataType, cutoff: Date): Record<string, unknown> {
  const value = type.time.kind === 'YMD' ? cutoff.toISOString().slice(0, 10) : cutoff;
  return { $and: [type.base, { [type.time.field]: { $lt: value } }] };
}

type Row = { _id: unknown; file?: string; files?: { name: string }[]; bytes?: number };

async function removeBlobs(type: ClickstreamDataType, rows: readonly Row[]) {
  const done: unknown[] = [];
  let files = 0;
  let failed = 0;
  for (const row of rows) {
    const names = type.files === 'RECORDING' ? (row.files ?? []).map((file) => file.name) : [row.file ?? ''].filter(Boolean);
    try {
      for (const name of names) await deleteClickstreamBlob(name);
      files += names.length;
      done.push(row._id);
    } catch {
      failed += 1;
    }
  }
  return { done, files, failed };
}

export async function cleanupType(type: ClickstreamDataType, days: number, ctx: CleanupContext, now = new Date()): Promise<TypeCleanup> {
  const cutoff = new Date(now.getTime() - days * DAY_MS);
  const match = cutoffMatch(type, cutoff);
  const result: TypeCleanup = { data_type: type.key, cutoff: cutoff.toISOString(), matched: await type.model.countDocuments(match), removed: 0, files: 0, bytes: 0, failed: 0, finished: true };
  if (ctx.dryRun || result.matched === 0) return result;
  for (;;) {
    if (Date.now() > ctx.deadline || (await ctx.isCancelled())) {
      result.finished = false;
      return result;
    }
    // Field-level types: matched rows lose the fields, so the same query moves on by itself.
    const rows = await type.model.find(match).sort({ _id: 1 }).limit(ctx.batchSize).select('_id file files bytes').lean<Row[]>();
    if (rows.length === 0) return result;
    const { done, files, failed } = type.files ? await removeBlobs(type, rows) : { done: rows.map((row) => row._id), files: 0, failed: 0 };
    if (done.length > 0) {
      if (type.unset) await type.model.updateMany({ _id: { $in: done } }, { $unset: Object.fromEntries(type.unset.map((field) => [field, ''])) });
      else await type.model.deleteMany({ _id: { $in: done } });
    }
    result.removed += done.length;
    result.files += files;
    result.failed += failed;
    result.bytes += rows.filter((row) => done.includes(row._id)).reduce((sum, row) => sum + (row.bytes ?? 0), 0);
    // A whole batch of failures would loop for ever on the same rows: stop and report.
    if (done.length === 0) {
      result.finished = false;
      return result;
    }
  }
}

/** Cleans every data type governed by one of `retentionKeys` (all of them when empty). */
export async function cleanupByRetention(retention: Readonly<Record<string, number>>, retentionKeys: readonly string[], ctx: CleanupContext): Promise<TypeCleanup[]> {
  const types = CLICKSTREAM_DATA_TYPES.filter((type) => retentionKeys.length === 0 || retentionKeys.includes(type.retention));
  const results: TypeCleanup[] = [];
  for (const type of types) {
    const days = retention[type.retention];
    if (!days) continue;
    results.push(await cleanupType(type, days, ctx));
  }
  return results;
}
