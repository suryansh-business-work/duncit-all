import { logs } from '@observability/log';
import { ReelProjectModel } from '@modules/ai/reel/reel.model';
import { uploadedFileService } from '@modules/platform/uploadedFile/uploadedFile.service';
import { startClusterJob } from '@utils/clusterJob';
import { inSequence } from '@utils/in-sequence';
import { VideoDeviceModel } from './device.model';
import { VideoJobModel, type IVideoJob } from './job.model';
import { VideoProjectModel } from './project.model';

/**
 * Clips nobody used do not stay on the server's disk, which it shares with the
 * database. Once a day: a clip older than the keep time that no video picked
 * and no reel holds loses its file and its record. A job that waited that long
 * for a computer which never came back is closed, and a pairing code nobody
 * spent is removed.
 */

const SWEEPER = { actorId: null, origin: 'server' };
const KEEP_DAYS = 30;
const DAY_MS = 86_400_000;
const BATCH = 100;

async function inUse(job: IVideoJob): Promise<boolean> {
  const id = String(job._id);
  const [picked, held] = await Promise.all([
    VideoProjectModel.exists({ 'takes.job_id': id }),
    ReelProjectModel.exists({ 'assets.provider_id': id }),
  ]);
  return Boolean(picked || held);
}

/** The same bytes are stored once, so a file another clip still names is left where it is. */
async function removeClip(job: IVideoJob): Promise<void> {
  const file = job.result?.media_file_id;
  const shared = file ? await VideoJobModel.exists({ _id: { $ne: job._id }, 'result.media_file_id': file }) : null;
  if (file && !shared) await uploadedFileService.remove(file, 'An unused Video Generation clip past its keep time.', SWEEPER);
  await VideoJobModel.deleteOne({ _id: job._id });
}

export async function sweepClips(now = Date.now()): Promise<number> {
  const before = new Date(now - KEEP_DAYS * DAY_MS);
  await VideoDeviceModel.deleteMany({ paired_at: null, pairing_expires_at: { $lt: new Date(now - DAY_MS) } });
  await VideoJobModel.updateMany(
    { status: 'QUEUED', created_at: { $lt: before } },
    { $set: { status: 'FAILED', error_code: 'EXPIRED', error: 'No computer came back to render this clip.', finished_at: new Date(now) } }
  );
  const old = await VideoJobModel.find({ status: { $in: ['READY', 'FAILED', 'CANCELLED'] }, finished_at: { $lt: before } })
    .sort({ finished_at: 1 })
    .limit(BATCH);
  const removed = await inSequence<IVideoJob, number>(old, async (job) => {
    if (await inUse(job)) return 0;
    await removeClip(job);
    return 1;
  });
  const count = removed.reduce((sum, item) => sum + item, 0);
  if (count > 0) logs.server.info('video-gen', 'sweep', { removed: count });
  return count;
}

export const startVideoGenRetention = () =>
  startClusterJob({ component: 'video-gen', operation: 'sweep', firstDelayMs: 20 * 60_000, intervalMs: DAY_MS, run: () => sweepClips() });
