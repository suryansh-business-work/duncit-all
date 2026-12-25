/**
 * The Tech console's view of the Notetaker: is the worker there, is the host
 * under pressure (and so new joins wait), how many meetings sit where, and
 * what today's notes cost. Read only.
 */
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { startOfAppDay } from '@utils/app-time';
import { NOTETAKER_NOTES_TASK, NOTETAKER_STATUSES } from './notetaker.constants';
import { NotetakerMeetingModel } from './notetaker.model';
import { notetakerSettingsService } from './notetakerSettings.service';
import { isWorkerConfigured, meetingWorker, type WorkerLoad, type WorkerLogin } from './notetaker.worker.client';
import { pauseReason, readHost } from './notetaker.pressure';

async function workerReading(): Promise<{ configured: boolean; load: WorkerLoad | null; error: string }> {
  if (!(await isWorkerConfigured())) return { configured: false, load: null, error: 'Add MEETING_WORKER_URL and MEETING_WORKER_SECRET in Tech › Environment.' };
  try {
    return { configured: true, load: await meetingWorker.load(), error: '' };
  } catch (error) {
    return { configured: true, load: null, error: error instanceof Error ? error.message : String(error) };
  }
}

/** A worker from before the sign-in check, or one that is down, answers nothing: that is UNKNOWN. */
const loginReading = async (): Promise<WorkerLogin> =>
  (await isWorkerConfigured()) ? meetingWorker.login().catch(() => ({ state: 'UNKNOWN' as const, checked_at: null })) : { state: 'UNKNOWN', checked_at: null };

export async function notetakerHealth(now = new Date()) {
  const today = startOfAppDay(now);
  const [login, settings, host, worker, grouped, meetingsToday, failedToday, cost] = await Promise.all([
    loginReading(),
    notetakerSettingsService.get(),
    readHost(),
    workerReading(),
    NotetakerMeetingModel.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    NotetakerMeetingModel.countDocuments({ created_at: { $gte: today } }),
    NotetakerMeetingModel.countDocuments({ created_at: { $gte: today }, status: 'FAILED' }),
    OpenAiUsageLogModel.aggregate<{ total: number }>([{ $match: { task: NOTETAKER_NOTES_TASK, created_at: { $gte: today } } }, { $group: { _id: null, total: { $sum: '$cost_usd' } } }]),
  ]);
  const counts = new Map(grouped.map((row) => [row._id, row.count]));
  const reason = pauseReason(host, worker.load, settings);
  return {
    worker_configured: worker.configured,
    worker_reachable: worker.load !== null,
    worker_error: worker.error,
    login_state: login.state,
    login_checked_at: login.checked_at,
    worker_active: worker.load?.active ?? 0,
    worker_max: worker.load?.max ?? 0,
    worker_cpu_percent: worker.load?.cpu_percent ?? null,
    worker_memory_percent: worker.load?.memory_percent ?? null,
    worker_disk_free_gb: worker.load?.disk_free_gb ?? null,
    host_cpu_percent: host.cpu_percent,
    host_memory_percent: host.memory_percent,
    host_disk_free_gb: host.disk_free_gb,
    paused: reason !== '',
    pause_reason: reason,
    queue: NOTETAKER_STATUSES.map((status) => ({ status, count: counts.get(status) ?? 0 })),
    meetings_today: meetingsToday,
    failed_today: failedToday,
    ai_cost_today_usd: Math.round((cost[0]?.total ?? 0) * 10_000) / 10_000,
    checked_at: now.toISOString(),
  };
}
