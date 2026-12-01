import { enqueue, startWorker } from '@config/queue';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { inSequence } from '@utils/in-sequence';
import { WorkflowModel } from '../models/workflow.model';
import { WorkflowApprovalModel } from '../models/workflowControl.model';
import { WorkflowRunModel, WorkflowStepModel } from '../models/workflowRun.model';
import { runDueSchedules } from '../services/schedules.service';
import { getWorkflowSettings } from '../services/settings.service';
import { WORKFLOW_LIMITS } from '../workflow.constants';
import { executeRun } from './runner';

/**
 * Gets runs going: through the queue (BullMQ) where there is one, else in the
 * background of this process. The tick wakes runs whose wait is over, starts
 * what is scheduled, takes over runs whose server went away and keeps the
 * number of runs working at once within the settings.
 */

const QUEUE = 'workflow-runs';
const TICK_MS = 15_000;

interface Job {
  runId: string;
}

async function roomFor(): Promise<boolean> {
  const settings = await getWorkflowSettings();
  if (settings.paused) return false;
  return (await WorkflowRunModel.countDocuments({ status: 'RUNNING' })) < settings.max_parallel_runs;
}

/** A workflow that runs one at a time waits for its run before. */
async function mustWait(runId: string): Promise<boolean> {
  const run = await WorkflowRunModel.findById(runId).select('workflow_id mode').lean();
  if (run?.mode !== 'LIVE') return false;
  const workflow = await WorkflowModel.findById(run.workflow_id).select('concurrency').lean();
  if (!workflow || workflow.concurrency === 'ALLOW') return false;
  return (await WorkflowRunModel.exists({ workflow_id: run.workflow_id, mode: 'LIVE', _id: { $ne: run._id }, status: { $in: ['RUNNING', 'WAITING', 'PAUSED'] } })) !== null;
}

/** Starts a queued run now when there is room; the tick starts it otherwise. */
export async function dispatchRun(runId: string): Promise<void> {
  if (!(await roomFor()) || (await mustWait(runId))) return;
  const queued = await enqueue<Job>(QUEUE, [{ name: 'run', data: { runId } }]);
  if (!queued) executeRun(runId).catch((error: unknown) => logs.server.error('workflow', 'dispatch', { error, run: runId }));
}

/** Puts a waiting run back in line. */
export async function wakeRun(runId: string): Promise<boolean> {
  const woken = await WorkflowRunModel.findOneAndUpdate({ _id: runId, status: 'WAITING' }, { $set: { status: 'QUEUED' } });
  if (woken) await dispatchRun(runId);
  return woken !== null;
}

const ENDED_CHILD = ['SUCCEEDED', 'FAILED', 'STOPPED', 'SKIPPED'];

/** Whether what a run waits for already happened, between it deciding to wait and saying so. */
export async function wakeIfAnswered(runId: string): Promise<void> {
  const steps = await WorkflowStepModel.find({ run_id: runId, status: { $in: ['WAITING', 'RUNNING'] } }).select('key child_run_id').lean();
  const [answered, childEnded] = await Promise.all([
    WorkflowApprovalModel.exists({ run_id: runId, step_key: { $in: steps.map((step) => step.key) }, status: { $ne: 'PENDING' } }),
    WorkflowRunModel.exists({ _id: { $in: steps.flatMap((step) => (step.child_run_id ? [step.child_run_id] : [])) }, status: { $in: ENDED_CHILD } }),
  ]);
  if (answered || childEnded) await wakeRun(runId);
}

async function expireApprovals(now: Date): Promise<void> {
  const due = await WorkflowApprovalModel.find({ status: 'PENDING', expires_at: { $lte: now } }).limit(100);
  await inSequence(due, async (approval) => {
    const expired = await WorkflowApprovalModel.findOneAndUpdate({ _id: approval._id, status: 'PENDING' }, { $set: { status: 'EXPIRED', decided_at: now } });
    if (expired) await wakeRun(String(approval.run_id));
  });
}

async function wakeDue(now: Date): Promise<void> {
  const due = await WorkflowRunModel.find({ status: 'WAITING', wait_kind: 'DELAY', resume_at: { $lte: now } }).select('_id').limit(100).lean();
  await inSequence(due, (run) => wakeRun(String(run._id)));
  // A safety net for a wake that was lost: a child that ended, an approval that was answered.
  const others = await WorkflowRunModel.find({ status: 'WAITING', wait_kind: { $ne: 'DELAY' } }).select('_id').limit(100).lean();
  await inSequence(others, (run) => wakeIfAnswered(String(run._id)));
}

async function takeOver(now: Date): Promise<void> {
  const lost = { status: 'RUNNING' as const, lease_until: { $lt: now } };
  await WorkflowRunModel.updateMany(
    { ...lost, recoveries: { $gte: WORKFLOW_LIMITS.maxRecoveries } },
    { $set: { status: 'FAILED', error_code: 'LOST', error_message: 'The server went away several times while this ran.', finished_at: now, worker_id: '' } }
  );
  await WorkflowRunModel.updateMany(lost, { $set: { status: 'QUEUED', worker_id: '' }, $inc: { recoveries: 1 } });
}

async function startQueued(): Promise<void> {
  const settings = await getWorkflowSettings();
  if (settings.paused) return;
  const running = await WorkflowRunModel.countDocuments({ status: 'RUNNING' });
  const room = settings.max_parallel_runs - running;
  if (room <= 0) return;
  const next = await WorkflowRunModel.find({ status: 'QUEUED' }).sort({ created_at: 1 }).select('_id').limit(room).lean();
  await inSequence(next, (run) => dispatchRun(String(run._id)));
}

async function removeOld(now: Date): Promise<void> {
  const { retention_days: days } = await getWorkflowSettings();
  const old = await WorkflowRunModel.find({ status: { $in: ENDED_CHILD }, finished_at: { $lt: new Date(now.getTime() - days * 86_400_000) } }).select('_id').limit(200).lean();
  if (!old.length) return;
  const ids = old.map((run) => run._id);
  await WorkflowStepModel.deleteMany({ run_id: { $in: ids } });
  await WorkflowApprovalModel.deleteMany({ run_id: { $in: ids } });
  await WorkflowRunModel.deleteMany({ _id: { $in: ids } });
}

export async function tick(now = new Date()): Promise<void> {
  await takeOver(now);
  await expireApprovals(now);
  await wakeDue(now);
  await runDueSchedules(now);
  await startQueued();
}

export function startWorkflows(): () => void {
  startWorker<Job>(QUEUE, (job) => executeRun(job.data.runId), { globalConcurrency: 20 });
  const stops = [
    startClusterJob({ component: 'workflow', operation: 'tick', firstDelayMs: 20_000, intervalMs: TICK_MS, run: () => tick() }),
    startClusterJob({ component: 'workflow', operation: 'retention', firstDelayMs: 600_000, intervalMs: 6 * 3_600_000, run: () => removeOld(new Date()) }),
  ];
  return () => stops.forEach((stop) => stop());
}
