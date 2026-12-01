import type { Types } from 'mongoose';
import { logs } from '@observability/log';
import { AnalysisModel } from '../analysis/analysis.model';
import { SpeechJobModel } from '../job/transcriptionJob.model';
import { speechSettingsService } from '../settings/speechSettings.service';
import { TranscriptModel } from './transcript.model';

/** Deleting words: on a person's request, and by age. A job's row stays, without them, as the record of what was done. */

const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH = 200;

/** Remove transcripts and everything read from them. */
export async function deleteTranscripts(ids: readonly Types.ObjectId[]): Promise<number> {
  if (ids.length === 0) return 0;
  await AnalysisModel.deleteMany({ transcript_id: { $in: ids } });
  await SpeechJobModel.updateMany({ transcript_id: { $in: ids } }, { $set: { transcript_id: null, analysis_id: null } });
  const res = await TranscriptModel.deleteMany({ _id: { $in: ids } });
  return res.deletedCount;
}

/** Everything kept for one source, when its owner is deleted or its recording is. */
export async function forgetSource(integration: string, sourceId: string): Promise<number> {
  const rows = await TranscriptModel.find({ integration, source_id: sourceId }).select('_id').lean();
  const removed = await deleteTranscripts(rows.map((row) => row._id));
  await SpeechJobModel.deleteMany({ integration, source_id: sourceId, active: false });
  return removed;
}

/** Apply the retention settings. Returns how many transcripts and job rows went. */
export async function purgeExpired(now = Date.now()): Promise<{ transcripts: number; jobs: number }> {
  const settings = await speechSettingsService.get();
  const out = { transcripts: 0, jobs: 0 };
  if (settings.transcript_retention_days > 0) {
    const oldest = new Date(now - settings.transcript_retention_days * DAY_MS);
    const rows = await TranscriptModel.find({ created_at: { $lt: oldest } }).select('_id').limit(BATCH).lean();
    out.transcripts = await deleteTranscripts(rows.map((row) => row._id));
  }
  if (settings.job_retention_days > 0) {
    const oldest = new Date(now - settings.job_retention_days * DAY_MS);
    // A row whose words are still kept is kept with them.
    const res = await SpeechJobModel.deleteMany({ active: false, transcript_id: null, created_at: { $lt: oldest } });
    out.jobs = res.deletedCount;
  }
  if (out.transcripts + out.jobs > 0) logs.server.info('speech', 'retention', out);
  return out;
}
