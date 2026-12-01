import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { inSequence } from '@utils/in-sequence';
import { isSchedulerLeader } from '@utils/schedulerLeader';
import { sweepSpool } from '../media/speech.media';
import { whisperConfig } from '../provider/whisper.config';
import { syncWhisper } from '../provider/whisper.pairing';
import { purgeExpired } from '../transcript/transcript.retention';
import { RUNNING_STATUSES } from '../speech.constants';
import { onSpeechKick } from './speech.kick';
import { deliver, LEASE_MS, MAX_DELIVERIES, runSpeechJob } from './speech.run';
import { SpeechJobModel, type LeanSpeechJob } from './transcriptionJob.model';

/**
 * Works the queue on the scheduler leader. The machine's own work happens in
 * the Speech Intelligence container; this process only moves files and waits,
 * so a long recording never slows a request down.
 */

const OWNER = `${hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
const TICK_MS = 5000;
const SWEEP_MS = 60_000;
const SWEEP_LIMIT = 20;
/** Files moved and watched beside the ones the engine works on, so its own queue is never empty between two jobs. */
const READY_AHEAD = 1;

const inHand = new Set<string>();

/** Take the next job that may run: the highest priority first, then whoever has waited longest. */
export async function claimNext(now = new Date()): Promise<LeanSpeechJob | null> {
  const job = await SpeechJobModel.findOneAndUpdate(
    { status: 'QUEUED', next_run_at: { $lte: now }, cancel_requested: false },
    { $set: { status: 'PREPROCESSING', lease_owner: OWNER, lease_until: new Date(now.getTime() + LEASE_MS) }, $inc: { attempts: 1 } },
    { new: true, sort: { priority: 1, next_run_at: 1 } }
  ).lean<LeanSpeechJob>();
  if (!job) return null;
  const started = job.started_at ?? now;
  await SpeechJobModel.updateOne({ _id: job._id }, { $set: { started_at: started, queue_ms: Math.max(0, started.getTime() - job.created_at.getTime()) } });
  return job;
}

async function concurrency(): Promise<number> {
  const { engine } = await whisperConfig();
  return Number(engine.max_concurrent_jobs) + READY_AHEAD;
}

/** Start as many jobs as there is room for. Resolves once they are started, not finished. */
export async function pump(): Promise<number> {
  const room = (await concurrency()) - inHand.size;
  if (room <= 0) return 0;
  const job = await claimNext();
  if (!job) return 0;
  const id = String(job._id);
  inHand.add(id);
  runSpeechJob(job)
    .catch((error: unknown) => logs.server.error('speech', 'worker', { error, job_id: id }))
    .finally(() => {
      inHand.delete(id);
      pumpSoon();
    });
  return 1 + (await pump());
}

function pumpSoon(): void {
  if (!isSchedulerLeader()) return;
  pump().catch((error: unknown) => logs.server.error('speech', 'pump', { error }));
}

/** Jobs whose process died: back in the queue, with the try they lost counted. */
export async function recoverAbandoned(now = new Date()): Promise<number> {
  const res = await SpeechJobModel.updateMany(
    { status: { $in: RUNNING_STATUSES }, lease_until: { $lt: now } },
    { $set: { status: 'QUEUED', lease_until: null, progress: 0, next_run_at: now } }
  );
  return res.modifiedCount;
}

/** Outcomes whose owner could not take them the first time. */
export async function redeliver(): Promise<number> {
  const due = await SpeechJobModel.find({ active: false, delivered: false, status: { $in: ['COMPLETED', 'FAILED'] }, delivery_attempts: { $lt: MAX_DELIVERIES } })
    .sort({ completed_at: 1 })
    .limit(SWEEP_LIMIT)
    .select('_id')
    .lean();
  await inSequence(due, (job) => deliver(job._id));
  return due.length;
}

/** Everything that keeps the queue honest, once a minute. */
export async function sweepSpeech(): Promise<void> {
  await recoverAbandoned();
  await redeliver();
  await syncWhisper().catch((error: unknown) => logs.server.warn('speech', 'sync', { error }));
  await purgeExpired();
  const { engine } = await whisperConfig();
  await sweepSpool(Number(engine.temp_retention_hours) * 60 * 60_000);
}

export function startSpeechWorker(): () => void {
  onSpeechKick(pumpSoon);
  const stopPump = startClusterJob({ component: 'speech', operation: 'pump', firstDelayMs: 20_000, intervalMs: TICK_MS, run: pump });
  const stopSweep = startClusterJob({ component: 'speech', operation: 'sweep', firstDelayMs: 45_000, intervalMs: SWEEP_MS, run: sweepSpeech });
  return () => {
    stopPump();
    stopSweep();
  };
}
