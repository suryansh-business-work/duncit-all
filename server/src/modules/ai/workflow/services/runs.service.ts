import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { startOfAppDay } from '@utils/app-time';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { dispatchRun } from '../engine/dispatch';
import { abortLocally } from '../engine/signals';
import { runIdentity } from '../engine/session';
import { lookupsFor } from '../engine/tools';
import type { WorkflowInput } from '../graph/graph.types';
import { exitsOf } from '../graph/nodeKinds';
import { hasErrors, validateGraph } from '../graph/validate';
import { isEmpty } from '../graph/values';
import { WorkflowModel, type IWorkflow } from '../models/workflow.model';
import { WorkflowApprovalModel, WorkflowDecisionModel } from '../models/workflowControl.model';
import { WorkflowRunModel, WorkflowStepModel, type IWorkflowRun } from '../models/workflowRun.model';
import { ACTIVE_RUN_STATUSES, ENDED_RUN_STATUSES, PAUSED_BY_SETTINGS, WorkflowStepError, type RunMode, type RunTrigger } from '../workflow.constants';
import { getWorkflowSettings } from './settings.service';

/** Starting, pausing, stopping, retrying and deleting runs. */

const bad = (message: string, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });

export interface StartInput {
  workflowId: string;
  /** Whoever pressed Run. A schedule has nobody: the workflow's owner it is. */
  actor?: AuthUser;
  inputs: Record<string, unknown>;
  mode: RunMode;
  trigger: RunTrigger;
  /** Started by an AI client for the person. */
  viaMcp?: boolean;
  scheduleId?: string;
  /** The message or comment that starts it. */
  event?: Record<string, unknown>;
  parentRunId?: string;
  depth?: number;
}

/** One input as its type, or why not. */
function inputValue(input: WorkflowInput, raw: unknown): unknown {
  const value = isEmpty(raw) ? input.default_value : raw;
  if (isEmpty(value)) {
    if (input.required) throw bad(`${input.label || input.key} is required`);
    return input.type === 'BOOLEAN' ? false : null;
  }
  if (input.type === 'NUMBER') {
    const number = Number(value);
    if (!Number.isFinite(number)) throw bad(`${input.label || input.key} must be a number`);
    return number;
  }
  if (input.type === 'BOOLEAN') return value === true || String(value).toLowerCase() === 'true';
  if (input.type === 'SELECT' && input.options.length && !input.options.includes(String(value))) throw bad(`${input.label || input.key} must be one of ${input.options.join(', ')}`);
  if (input.type === 'DATE' && Number.isNaN(Date.parse(String(value)))) throw bad(`${input.label || input.key} must be a date`);
  if (input.type === 'JSON' && typeof value === 'string') {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      throw bad(`${input.label || input.key} is not JSON`);
    }
  }
  return value;
}

export function resolveInputs(inputs: readonly WorkflowInput[], given: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(inputs.map((input) => [input.key, inputValue(input, given[input.key])]));
}

async function loadWorkflow(id: string): Promise<IWorkflow> {
  const workflow = Types.ObjectId.isValid(id) ? await WorkflowModel.findOne({ _id: id, deleted_at: null }) : null;
  if (!workflow) throw bad('This workflow is not there any more', 'NOT_FOUND');
  return workflow;
}

function assertStartable(workflow: IWorkflow, input: StartInput): void {
  if (workflow.status === 'ARCHIVED') throw bad('This workflow is archived');
  // A draft can be tried out; on its own, or for real, it must have been switched on.
  if (input.mode === 'LIVE' && !['MANUAL', 'RERUN'].includes(input.trigger) && workflow.status !== 'ACTIVE') throw bad('This workflow is not active');
  if (workflow.status === 'PAUSED' && input.mode === 'LIVE') throw bad('This workflow is paused');
}

async function assertAllowance(): Promise<void> {
  const settings = await getWorkflowSettings();
  if (settings.paused) throw bad('All workflows are paused in Workflow Settings', 'PAUSED');
  const today = await WorkflowRunModel.countDocuments({ created_at: { $gte: startOfAppDay() } });
  if (today >= settings.max_runs_per_day) throw bad(`Today's limit of ${settings.max_runs_per_day} runs is reached`, 'LIMIT_REACHED');
}

export async function startRun(input: StartInput): Promise<IWorkflowRun> {
  const workflow = await loadWorkflow(input.workflowId);
  assertStartable(workflow, input);
  await assertAllowance();
  const runAs = input.actor?.id ?? workflow.owner_id;
  let user: AuthUser;
  try {
    user = await runIdentity(runAs);
  } catch (error) {
    throw error instanceof WorkflowStepError ? bad(error.message, error.code) : error;
  }
  // Plain copies: a run keeps the drawing as it is now.
  const { nodes, edges, inputs } = workflow.toObject() as Pick<IWorkflow, 'nodes' | 'edges' | 'inputs'>;
  const graph = { nodes, edges };
  const issues = validateGraph(graph, inputs, await lookupsFor(user, String(workflow._id)));
  if (hasErrors(issues)) throw bad(`Fix the workflow first: ${issues.find((issue) => issue.level === 'ERROR')?.message}`, 'INVALID_WORKFLOW');
  const base = {
    workflow_id: workflow._id,
    workflow_name: workflow.name,
    version: workflow.version,
    graph: { ...graph, inputs },
    mode: input.mode,
    trigger: input.viaMcp ? 'MCP' : input.trigger,
    started_by: input.actor?.id ?? '',
    run_as: runAs,
    schedule_id: input.scheduleId ?? '',
    parent_run_id: input.parentRunId ?? '',
    depth: input.depth ?? 0,
    event: input.event ?? null,
    inputs: resolveInputs(inputs, input.inputs),
  };
  if (input.mode === 'LIVE' && workflow.concurrency !== 'ALLOW') {
    const going = await WorkflowRunModel.exists({ workflow_id: workflow._id, mode: 'LIVE', status: { $in: ACTIVE_RUN_STATUSES } });
    if (going && workflow.concurrency === 'SKIP') {
      if (input.trigger !== 'SCHEDULE') throw bad('A run of this workflow is still going', 'ALREADY_RUNNING');
      return WorkflowRunModel.create({ ...base, status: 'SKIPPED', message: 'The run before it was still going.', finished_at: new Date() });
    }
    if (going) return WorkflowRunModel.create({ ...base, status: 'QUEUED', message: 'Waits for the run before it.' });
  }
  const run = await WorkflowRunModel.create({ ...base, status: 'QUEUED' });
  await dispatchRun(String(run._id));
  return run;
}

export async function findRun(id: string): Promise<IWorkflowRun> {
  const run = Types.ObjectId.isValid(id) ? await WorkflowRunModel.findById(id) : null;
  if (!run) throw bad('This run is not there any more', 'NOT_FOUND');
  return run;
}

/** A running run stops at its next step; one that is only waiting or queued stops now. */
export async function pauseRun(id: string): Promise<IWorkflowRun> {
  const run = await findRun(id);
  if (run.status === 'RUNNING') await WorkflowRunModel.updateOne({ _id: run._id, status: 'RUNNING' }, { $set: { control: 'PAUSE' } });
  else if (run.status === 'QUEUED') await WorkflowRunModel.updateOne({ _id: run._id, status: 'QUEUED' }, { $set: { status: 'PAUSED' } });
  else throw bad('Only a run that is working can be paused');
  return findRun(id);
}

export async function resumeRun(id: string): Promise<IWorkflowRun> {
  const run = await findRun(id);
  if (run.status === 'RUNNING' && run.control === 'PAUSE') await WorkflowRunModel.updateOne({ _id: run._id, control: 'PAUSE' }, { $set: { control: 'NONE' } });
  else if (run.status === 'PAUSED') {
    await WorkflowRunModel.updateOne({ _id: run._id, status: 'PAUSED' }, { $set: { status: 'QUEUED', control: 'NONE', wait_kind: '' } });
    await dispatchRun(String(run._id));
  } else throw bad('This run is not paused');
  return findRun(id);
}

export const STOP_MODES = ['AFTER_STEP', 'NOW'] as const;
export type StopMode = (typeof STOP_MODES)[number];

export async function stopRun(id: string, mode: StopMode): Promise<IWorkflowRun> {
  const run = await findRun(id);
  if (ENDED_RUN_STATUSES.includes(run.status)) throw bad('This run has already ended');
  if (run.status === 'RUNNING') {
    await WorkflowRunModel.updateOne({ _id: run._id, status: 'RUNNING' }, { $set: { control: mode === 'NOW' ? 'CANCEL' : 'STOP' } });
    if (mode === 'NOW') abortLocally(id);
  } else {
    await WorkflowRunModel.updateOne({ _id: run._id, status: run.status }, { $set: { status: 'STOPPED', finished_at: new Date(), message: 'Stopped by a person.', control: 'NONE' } });
    await WorkflowApprovalModel.updateMany({ run_id: run._id, status: 'PENDING' }, { $set: { status: 'CANCELLED' } });
    await WorkflowStepModel.updateMany({ run_id: run._id, status: { $in: ['WAITING', 'RUNNING'] } }, { $set: { status: 'SKIPPED', finished_at: new Date() } });
  }
  // What it was waiting for is stopped with it.
  const children = await WorkflowRunModel.find({ parent_run_id: id, status: { $in: ACTIVE_RUN_STATUSES } }).select('_id').lean();
  await Promise.all(children.map((child) => stopRun(String(child._id), mode)));
  return findRun(id);
}

/** Forgets what did not work, so carrying on does it again. Finished steps stay done. */
async function reopenSteps(run: IWorkflowRun): Promise<void> {
  const again = { $in: ['FAILED', 'INTERRUPTED', 'SKIPPED', 'RUNNING', 'WAITING'] };
  const agents = await WorkflowStepModel.find({ run_id: run._id, kind: 'ai_agent', status: again }).select('key').lean();
  const stamp = Date.now();
  // An agent starts over; what it did before stays in the history under another place.
  await Promise.all(
    agents.map(async ({ key }) => {
      const actions = await WorkflowStepModel.find({ run_id: run._id, parent_key: key }).select('key').lean();
      await Promise.all(actions.map((action) => WorkflowStepModel.updateOne({ _id: action._id }, { $set: { key: `${action.key}@${stamp}` } })));
      await WorkflowApprovalModel.updateMany({ run_id: run._id, step_key: { $in: actions.map((action) => action.key) } }, [{ $set: { step_key: { $concat: ['$step_key', `@${stamp}`] } } }]);
    })
  );
  await WorkflowStepModel.updateMany({ run_id: run._id, kind: 'loop', status: again }, { $set: { status: 'RUNNING', finished_at: null } });
  const open = await WorkflowStepModel.find({ run_id: run._id, kind: { $ne: 'loop' }, parent_key: '', status: again }).select('key').lean();
  // Its unanswered or refused request is asked again.
  await WorkflowApprovalModel.deleteMany({ run_id: run._id, step_key: { $in: open.map((step) => step.key) }, status: { $ne: 'APPROVED' } });
  await WorkflowStepModel.deleteMany({ run_id: run._id, kind: { $ne: 'loop' }, parent_key: '', status: again });
}

export interface RetryInput {
  /** RETRY does the failed step again, SKIP goes on without it. */
  mode: 'RETRY' | 'SKIP';
}

export async function retryRun(id: string, { mode }: RetryInput): Promise<IWorkflowRun> {
  const run = await findRun(id);
  if (run.status !== 'FAILED' && run.status !== 'STOPPED') throw bad('Only a failed or stopped run can be carried on');
  if (run.revert_status !== 'NONE') throw bad('The changes of this run were taken back, so it cannot carry on. Run it again instead');
  await getWorkflowSettings().then((settings) => {
    if (settings.paused) throw bad('All workflows are paused in Workflow Settings', 'PAUSED');
  });
  const failed = await WorkflowStepModel.findOne({ run_id: run._id, parent_key: '', status: { $in: ['FAILED', 'INTERRUPTED'] } });
  if (mode === 'SKIP' && !failed) throw bad('No step of this run failed');
  await reopenSteps(run);
  if (mode === 'SKIP' && failed) {
    const node = run.graph.nodes.find((one) => one.id === failed.node_id);
    const exit = node ? (exitsOf(node.kind, node.config)[0] ?? 'next') : 'next';
    const kept = failed.toObject();
    await WorkflowStepModel.create({ ...kept, _id: undefined, status: 'SKIPPED', exit, output: null, in_flight: false, error_message: kept.error_message });
  }
  await WorkflowRunModel.updateOne(
    { _id: run._id, status: run.status },
    { $set: { status: 'QUEUED', control: 'NONE', finished_at: null, error_code: '', error_message: '', error_node_id: '', message: '', recoveries: 0 } }
  );
  await dispatchRun(id);
  return findRun(id);
}

export async function rerun(id: string, actor: AuthUser): Promise<IWorkflowRun> {
  const run = await findRun(id);
  return startRun({ workflowId: String(run.workflow_id), actor, inputs: run.inputs, event: run.event ?? undefined, mode: run.mode, trigger: 'RERUN' });
}

export async function deleteRun(id: string): Promise<boolean> {
  const run = await findRun(id);
  if (!ENDED_RUN_STATUSES.includes(run.status)) throw bad('Stop the run before deleting it');
  await Promise.all([
    WorkflowStepModel.deleteMany({ run_id: run._id }),
    WorkflowApprovalModel.deleteMany({ run_id: run._id }),
    WorkflowDecisionModel.deleteMany({ run_id: run._id, verdict: 'PENDING' }),
  ]);
  await run.deleteOne();
  return true;
}

/** Everything the kill switch paused carries on. */
export async function resumeAll(): Promise<number> {
  const { modifiedCount } = await WorkflowRunModel.updateMany({ status: 'PAUSED', wait_kind: PAUSED_BY_SETTINGS }, { $set: { status: 'QUEUED', wait_kind: '', control: 'NONE' } });
  return modifiedCount;
}

const TABLE: TableEntityConfig = {
  searchFields: ['workflow_name', 'message', 'error_message'],
  sortFields: { workflow_name: 'workflow_name', status: 'status', active_ms: 'active_ms', tokens_used: 'tokens', changes: 'changes', tool_calls: 'tool_calls', started_at: 'started_at', finished_at: 'finished_at', created_at: 'created_at' },
  filterFields: {
    workflow_id: { path: 'workflow_id', type: 'enum' },
    schedule_id: { path: 'schedule_id', type: 'enum' },
    status: { path: 'status', type: 'enum' },
    mode: { path: 'mode', type: 'enum' },
    trigger: { path: 'trigger', type: 'enum' },
    revert_status: { path: 'revert_status', type: 'enum' },
    no_output: { path: 'no_output', type: 'boolean' },
    active_ms: { path: 'active_ms', type: 'number' },
    changes: { path: 'changes', type: 'number' },
    tokens_used: { path: 'tokens', type: 'number' },
    created_at: { path: 'created_at', type: 'date' },
    finished_at: { path: 'finished_at', type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const runsTable = (query: TableQueryInput | null | undefined) => runTableQuery<IWorkflowRun>(WorkflowRunModel, {}, query, TABLE, { projection: { graph: 0, output: 0 } });
