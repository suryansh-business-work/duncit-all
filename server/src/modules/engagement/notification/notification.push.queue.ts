/**
 * The push leg of a notification, off the request that raised it.
 *
 * The inbox row is already written when a job is queued, so the person sees the
 * note at once; only the calls to the push services wait their turn. Without the
 * queue (no REDIS_QUEUE_URL, or it refused) `queuePush` answers false and the
 * caller pushes inline, as before.
 */
import { enqueue, startWorker } from '@config/queue';
import { chunks } from '@utils/chunks';
import { NotificationModel } from './notification.model';
import { ensureVapid, pushToBrowsers, pushToPhones, tallyPushes } from './notification.push';

const QUEUE = 'push';
/** One job's worth of people, so a broadcast never opens thousands of sockets at once. */
const PEOPLE_PER_JOB = 500;
const CONCURRENCY = 4;

interface PushJob {
  notificationId: string;
  userIds: string[];
}

/** True when the pushes are queued. */
export function queuePush(notificationId: string, userIds: readonly string[]): Promise<boolean> {
  return enqueue<PushJob>(
    QUEUE,
    chunks(userIds, PEOPLE_PER_JOB).map((people) => ({
      name: 'notification',
      data: { notificationId, userIds: people },
      // A device that already got it must not get it again because a later one failed.
      opts: { attempts: 1 },
    }))
  );
}

/** Push one job and add what happened to the notification's counts. */
export async function deliverQueuedPush({ notificationId, userIds }: PushJob): Promise<void> {
  const message = await NotificationModel.findById(notificationId).lean();
  // Withdrawn while it waited (a follow request taken back): nothing to say.
  if (!message) return;
  await ensureVapid();
  const outcomes = [
    ...(await pushToBrowsers(message, userIds)),
    ...(await pushToPhones(message, userIds)),
  ];
  const { delivered, failed } = tallyPushes(outcomes);
  await NotificationModel.updateOne(
    { _id: notificationId },
    { $inc: { delivered_count: delivered, failed_count: failed } }
  );
}

/** Consume the push queue in this process (a no-op without REDIS_QUEUE_URL). */
export function startPushWorker(): void {
  startWorker<PushJob>(QUEUE, (job) => deliverQueuedPush(job.data), {
    globalConcurrency: CONCURRENCY,
    maxStalledCount: 0,
  });
}
