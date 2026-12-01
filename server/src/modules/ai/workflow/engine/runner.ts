import { requestIdentity } from '@observability/requestIdentity';
import { logs } from '@observability/log';
import { topologyOf } from '../graph/topology';
import { isEmptyResult } from '../graph/values';
import { WorkflowModel, type IWorkflow } from '../models/workflow.model';
import { WorkflowApprovalModel } from '../models/workflowControl.model';
import { WorkflowRunModel, WorkflowStepModel, type IWorkflowRun } from '../models/workflowRun.model';
import { notifyFailure } from '../services/notify';
import { getWorkflowSettings } from '../services/settings.service';
import { LEASE_MS, PAUSED_BY_SETTINGS, WORKFLOWS_PORTAL_KEY, WorkflowStepError, type RunStatus } from '../workflow.constants';
import type { RunContext } from './context';
import { runMain } from './level';
import { buildRunSession, runIdentity } from './session';
import { Halt, Suspend, WORKER_ID, watchRun } from './signals';

/**
 * A run from where it is to where it stops: the end, a wait, a pause or a
 * failure. Safe to call again at any moment; only one process works on a run
 * at a time (its lease), and what is already done is taken from the record.
 */

const CLAIMABLE: readonly RunStatus[] = ['QUEUED'];

async function claim(runId: string): Promise<IWorkflowRun | null> {
  const now = new Date();
  return WorkflowRunModel.findOneAndUpdate(
    { _id: runId, status: { $in: CLAIMABLE } },
    { $set: { status: 'RUNNING', worker_id: WORKER_ID, lease_until: new Date(now.getTime() + LEASE_MS), working_since: now, wait_kind: '', resume_at: null } },
    { new: true }
  );
}

interface Ending {
  status: RunStatus;
  patch: Partial<IWorkflowRun>;
}

function endingOf(error: unknown, ctx: RunContext | null): Ending {
  if (error === null && ctx) {
    const output = ctx.ended ? ctx.ended.output : ctx.last.output;
    const message = ctx.ended?.message ?? '';
    if (ctx.ended?.failed) return { status: 'FAILED', patch: { output, message, error_code: 'ENDED_AS_FAILED', error_message: message || 'The workflow ended as failed.' } };
    return { status: 'SUCCEEDED', patch: { output, message, no_output: isEmptyResult(output), error_code: '', error_message: '', error_node_id: '' } };
  }
  if (error instanceof Suspend) return { status: 'WAITING', patch: { wait_kind: error.kind, resume_at: error.resumeAt } };
  if (error instanceof Halt) {
    if (error.control === 'PAUSE') return { status: 'PAUSED', patch: { control: 'NONE', wait_kind: error.bySettings ? PAUSED_BY_SETTINGS : '' } };
    return { status: 'STOPPED', patch: { control: 'NONE', message: 'Stopped by a person.' } };
  }
  const failure = error instanceof WorkflowStepError ? error : new WorkflowStepError('INTERNAL', 'The run failed unexpectedly. The error is in the logs.');
  return { status: 'FAILED', patch: { error_code: failure.code, error_message: failure.message.slice(0, 2000), error_node_id: (failure as { nodeId?: string }).nodeId ?? '' } };
}

const ENDED = new Set<RunStatus>(['SUCCEEDED', 'FAILED', 'STOPPED']);

/** What the steps add up to, counted from the record so nothing is counted twice. */
async function totals(run: IWorkflowRun) {
  const [sum] = await WorkflowStepModel.aggregate<{ tokens: number; calls: number; changes: number }>([
    { $match: { run_id: run._id } },
    {
      $group: {
        _id: null,
        // An agent's own actions carry no tokens; the agent step does.
        tokens: { $sum: '$tokens' },
        calls: { $sum: { $cond: [{ $and: [{ $ne: ['$tool', ''] }, { $in: ['$status', ['SUCCEEDED', 'FAILED']] }] }, 1, 0] } },
        changes: { $sum: { $cond: [{ $and: ['$changed', { $ne: ['$kind', 'ai_agent'] }] }, 1, 0] } },
      },
    },
  ]);
  return { tokens: sum?.tokens ?? 0, tool_calls: sum?.calls ?? 0, changes: sum?.changes ?? 0 };
}

/** A run that ended never asks for anything again. */
async function tidy(run: IWorkflowRun, status: RunStatus, workflow: IWorkflow | null): Promise<void> {
  await WorkflowApprovalModel.updateMany({ run_id: run._id, status: 'PENDING' }, { $set: { status: 'CANCELLED' } });
  await WorkflowStepModel.updateMany({ run_id: run._id, status: { $in: ['RUNNING', 'WAITING'] } }, { $set: { status: 'SKIPPED', finished_at: new Date() } });
  if (run.mode !== 'LIVE' || !workflow) return;
  await WorkflowModel.updateOne(
    { _id: workflow._id },
    {
      $inc: { run_count: 1, success_count: status === 'SUCCEEDED' ? 1 : 0, failure_count: status === 'FAILED' ? 1 : 0, empty_count: status === 'SUCCEEDED' && run.no_output && run.changes === 0 ? 1 : 0, total_ms: run.active_ms },
      $set: { last_run_at: new Date(), last_status: status },
    }
  );
  if (status === 'FAILED' && workflow.notify_on_failure) await notifyFailure(run, workflow.owner_id);
}

/** The run another run is waiting for has ended: the other one may carry on. */
async function wakeParent(run: IWorkflowRun): Promise<void> {
  if (!run.parent_run_id) return;
  const { wakeRun } = await import('./dispatch');
  await wakeRun(run.parent_run_id);
}

async function finish(run: IWorkflowRun, ending: Ending, workedMs: number, workflow: IWorkflow | null): Promise<void> {
  const ended = ENDED.has(ending.status);
  const saved = await WorkflowRunModel.findOneAndUpdate(
    { _id: run._id, worker_id: WORKER_ID },
    { $set: { ...ending.patch, ...(await totals(run)), status: ending.status, lease_until: null, working_since: null, worker_id: '', ...(ended ? { finished_at: new Date(), control: 'NONE' } : {}) }, $inc: { active_ms: workedMs } },
    { new: true }
  );
  if (!saved) return;
  if (ended) {
    await tidy(saved, ending.status, workflow);
    await wakeParent(saved);
    return;
  }
  // Answered while the run was still putting itself down: carry on at once.
  if (ending.status === 'WAITING') {
    const { wakeIfAnswered } = await import('./dispatch');
    await wakeIfAnswered(String(saved._id));
  }
}

async function contextFor(run: IWorkflowRun, workflow: IWorkflow, signal: AbortSignal): Promise<RunContext> {
  const user = await runIdentity(run.run_as);
  const [session, settings, steps] = await Promise.all([
    buildRunSession(user, () => signal.aborted),
    getWorkflowSettings(),
    WorkflowStepModel.find({ run_id: run._id, parent_key: '' }),
  ]);
  return {
    run,
    runId: String(run._id),
    workflow,
    user,
    session,
    settings,
    signal,
    values: {},
    results: {},
    done: new Map(steps.map((step) => [step.key, step])),
    last: { output: null },
    ended: null,
  };
}

async function work(run: IWorkflowRun, workflow: IWorkflow, signal: AbortSignal): Promise<Ending> {
  let ctx: RunContext | null = null;
  try {
    ctx = await contextFor(run, workflow, signal);
    const scoped = ctx;
    const identity = { user: { id: scoped.user.id, email: scoped.user.email ?? undefined, roles: scoped.user.roles }, client: { surface: 'PORTAL', app: WORKFLOWS_PORTAL_KEY }, surface: 'PORTAL', app: WORKFLOWS_PORTAL_KEY };
    await requestIdentity.run(identity, () => runMain(scoped, run.graph, topologyOf(run.graph)));
    return endingOf(null, scoped);
  } catch (error) {
    if (!(error instanceof Suspend || error instanceof Halt || error instanceof WorkflowStepError)) logs.server.error('workflow', 'run', { error, run: String(run._id) });
    return endingOf(error, ctx);
  }
}

/** Works on a run until it stops. Never throws: how it ended is on the run. */
export async function executeRun(runId: string): Promise<void> {
  const run = await claim(runId);
  if (!run) return;
  const workflow = await WorkflowModel.findById(run.workflow_id);
  if (!run.started_at) {
    run.started_at = new Date();
    await WorkflowRunModel.updateOne({ _id: run._id }, { $set: { started_at: run.started_at } });
  }
  const started = Date.now();
  if (!workflow || workflow.deleted_at) {
    await finish(run, { status: 'STOPPED', patch: { message: 'The workflow was deleted.' } }, 0, null);
    return;
  }
  const budget = workflow.max_minutes * 60_000 - run.active_ms;
  const watch = watchRun(runId);
  const limit = setTimeout(() => {
    WorkflowRunModel.updateOne({ _id: run._id }, { $set: { control: 'STOP', message: `Stopped after ${workflow.max_minutes} minutes of work.` } }).catch(() => undefined);
  }, Math.max(1000, budget));
  limit.unref?.();
  try {
    await finish(run, await work(run, workflow, watch.signal), Date.now() - started, workflow);
  } catch (error) {
    logs.server.error('workflow', 'finish', { error, run: runId });
  } finally {
    clearTimeout(limit);
    watch.stop();
  }
}
