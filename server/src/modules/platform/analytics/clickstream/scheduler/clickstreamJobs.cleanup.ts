import { cleanupByRetention, type TypeCleanup } from '../data/clickstreamRetention';
import { RecordingModel, ReplayChunkModel } from '../replay/clickstreamReplay.model';
import { HeatmapBackgroundModel } from '../heatmap/clickstreamHeatmap.model';
import { deleteClickstreamBlob, listClickstreamBlobs } from '../storage/clickstreamBlobs';
import { emptyResult, type JobContext, type JobResult } from './clickstreamJobs.types';

/** The retention and cleanup jobs: each cleans the data types of its own policies. */

function resultOf(cleaned: readonly TypeCleanup[]): JobResult {
  return {
    processed: cleaned.reduce((sum, row) => sum + row.matched, 0),
    deleted: cleaned.reduce((sum, row) => sum + row.removed, 0),
    failed: cleaned.reduce((sum, row) => sum + row.failed, 0),
    bytes_recovered: cleaned.reduce((sum, row) => sum + row.bytes, 0),
    details: { types: cleaned, finished: cleaned.every((row) => row.finished) },
  };
}

export const retentionJob = (keys: readonly string[]) => async (ctx: JobContext): Promise<JobResult> =>
  resultOf(await cleanupByRetention(ctx.config.retention, keys, ctx));

const ORPHAN_GRACE_MS = 60 * 60_000;

/**
 * Files in the private store that no replay chunk, recording or heatmap
 * background names any more (an upload whose row was never written, a crash
 * between file and row). Only files marked as the clickstream's, and only
 * after an hour, so an upload in flight is never taken.
 */
export async function orphanedFileCleanup(ctx: JobContext): Promise<JobResult> {
  const files = (await listClickstreamBlobs()).filter((file) => ctx.now.getTime() - file.modified.getTime() > ORPHAN_GRACE_MS);
  if (files.length === 0) return emptyResult({ scanned: 0 });
  const names = files.map((file) => file.name);
  const [chunks, recordings, backgrounds] = await Promise.all([
    ReplayChunkModel.distinct('file', { file: { $in: names } }),
    RecordingModel.distinct('files.name', { 'files.name': { $in: names } }),
    HeatmapBackgroundModel.distinct('file_path', { file_path: { $in: names } }),
  ]);
  const referenced = new Set<string>([...chunks, ...recordings, ...backgrounds].map(String));
  const orphans = files.filter((file) => !referenced.has(file.name));
  const result = emptyResult({ scanned: files.length, orphans: orphans.length });
  result.processed = files.length;
  for (const orphan of orphans) {
    if (Date.now() > ctx.deadline || (await ctx.isCancelled())) break;
    if (ctx.dryRun) continue;
    try {
      await deleteClickstreamBlob(orphan.name);
      result.deleted += 1;
      result.bytes_recovered += orphan.bytes;
    } catch {
      result.failed += 1;
    }
  }
  return result;
}
