import { logs } from '@observability/log';
import type { WorkflowNode } from '../graph/graph.types';
import { exitsOf, nodeKind } from '../graph/nodeKinds';
import { isEmptyResult, renderValue, type Vars } from '../graph/values';
import { WorkflowStepModel, type IWorkflowStep } from '../models/workflowRun.model';
import { WORKFLOW_LIMITS, WorkflowStepError } from '../workflow.constants';
import { varsFor, type RunContext, type StepContext, type StepOutcome } from './context';
import { EXECUTORS } from './executors';
import { Halt, Suspend, checkControl } from './signals';

/**
 * One step, once. What it answered is written down before the run moves on, so
 * a run that carries on (after an approval, a wait, a pause or a restart) goes
 * through the same steps and takes every finished one from the record.
 */

/** Kinds whose work is safe to do again: they change nothing outside the run. */
const REPEATABLE = new Set(['start', 'condition', 'switch', 'merge', 'delay', 'set_variable', 'transform', 'assert', 'end', 'ai_compose', 'ai_decision', 'ai_agent', 'intel_search', 'subflow', 'approval']);

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function assertSize(value: unknown): void {
  const size = JSON.stringify(value ?? null).length;
  if (size > WORKFLOW_LIMITS.maxOutputChars) {
    throw new WorkflowStepError('TOO_LARGE', `The result is ${size} characters, more than a step may keep. Ask for less: a smaller page, a filter or fewer fields.`);
  }
}

/** What the step works with, references filled in, for the history. A very large one keeps its settings as written. */
function inputOf(config: Record<string, unknown>, vars: Vars): unknown {
  const rendered = renderValue(config, vars);
  return JSON.stringify(rendered).length > WORKFLOW_LIMITS.maxInputChars ? config : rendered;
}

async function openStep(ctx: RunContext, node: WorkflowNode, key: string, input: unknown): Promise<IWorkflowStep> {
  const existing = ctx.done.get(key);
  if (existing) {
    if (existing.status === 'WAITING') await WorkflowStepModel.updateOne({ _id: existing._id }, { $set: { status: 'RUNNING' } });
    return existing;
  }
  const created = await WorkflowStepModel.create({ run_id: ctx.run._id, workflow_id: ctx.workflow._id, key, node_id: node.id, kind: node.kind, title: node.title, input, started_at: new Date() });
  ctx.done.set(key, created);
  return created;
}

async function closeStep(ctx: RunContext, step: IWorkflowStep, patch: Partial<IWorkflowStep>): Promise<void> {
  const finished = new Date();
  const set = { ...patch, in_flight: false, finished_at: finished, duration_ms: finished.getTime() - step.started_at.getTime() };
  Object.assign(step, set);
  await WorkflowStepModel.updateOne({ _id: step._id }, { $set: set });
  ctx.done.set(step.key, step);
}

/** A step that takes longer than it may. The work itself is told to stop where it can be. */
async function withTimeout<T>(work: Promise<T>, seconds: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new WorkflowStepError('TIMEOUT', `The step took longer than ${seconds} seconds.`, true)), seconds * 1000);
    timer.unref?.();
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

function asFailure(error: unknown, ctx: RunContext): WorkflowStepError {
  if (error instanceof WorkflowStepError) return error;
  if (ctx.signal.aborted) throw new Halt('CANCEL');
  logs.server.error('workflow', 'step', { error, run: ctx.runId });
  return new WorkflowStepError('INTERNAL', 'The step failed unexpectedly. The error is in the logs.');
}

async function attempt(step: StepContext, tries: number): Promise<StepOutcome> {
  const { ctx, node, config } = step;
  try {
    const run = EXECUTORS[node.kind];
    if (!run) throw new WorkflowStepError('UNKNOWN_KIND', `There is no step kind called ${node.kind}.`);
    const outcome = await withTimeout(Promise.resolve(run(step)), Number(config.timeout_seconds) || 1800);
    assertSize(outcome.output);
    return outcome;
  } catch (error) {
    if (error instanceof Suspend || error instanceof Halt) throw error;
    const failure = asFailure(error, ctx);
    const left = Math.min(Number(config.retries) || 0, WORKFLOW_LIMITS.maxRetries) - tries;
    if (left <= 0 || !failure.retryable) throw failure;
    await pause((Number(config.retry_wait_seconds) || 10) * 1000);
    await checkControl(ctx.runId, ctx.signal);
    await WorkflowStepModel.updateOne({ _id: step.step._id }, { $inc: { attempts: 1 } });
    return attempt(step, tries + 1);
  }
}

/** What a step with nothing to show leaves by. */
function emptyExit(node: WorkflowNode, config: Record<string, unknown>, outcome: StepOutcome): string {
  if (outcome.exit !== 'next' || !nodeKind(node.kind)?.mayBeEmpty || !isEmptyResult(outcome.output)) return outcome.exit;
  if (config.on_empty === 'fail') throw new WorkflowStepError('NO_OUTPUT', 'The step ran and brought nothing back.');
  return config.on_empty === 'branch' ? 'empty' : outcome.exit;
}

/** A finished step's part in the run: its result is there for the steps after it. */
export function recall(ctx: RunContext, node: WorkflowNode, step: IWorkflowStep): void {
  ctx.results[node.id] = step.output ?? null;
  if (node.kind === 'set_variable' && step.status === 'SUCCEEDED') ctx.values[String(node.config.name)] = step.output ?? null;
  if (node.kind === 'end' && step.status === 'SUCCEEDED') {
    const kept = (step.state ?? {}) as { message?: string; failed?: boolean };
    ctx.ended = { output: step.output, message: kept.message ?? '', failed: kept.failed === true };
  }
  if (!['start', 'merge', 'note', 'end'].includes(node.kind)) ctx.last.output = step.output ?? null;
}

const FINISHED = new Set(['SUCCEEDED', 'SKIPPED']);

async function fail(step: StepContext, failure: WorkflowStepError): Promise<string> {
  const { ctx, node, config } = step;
  const mode = nodeKind(node.kind)?.executes ? config.on_error : 'stop';
  const goesOn = mode === 'continue' || (mode === 'branch' && exitsOf(node.kind, config).includes('error'));
  const exit = mode === 'branch' ? 'error' : 'next';
  const output = goesOn ? { error: { code: failure.code, message: failure.message } } : null;
  await closeStep(ctx, step.step, { status: goesOn ? 'SUCCEEDED' : 'FAILED', exit: goesOn ? exit : '', output, error_code: failure.code, error_message: failure.message.slice(0, 2000) });
  if (!goesOn) throw Object.assign(failure, { nodeId: node.id });
  recall(ctx, node, step.step);
  return exit;
}

/** Runs one step in its place, or takes it from the record. Answers the exit it left by. */
export async function runStep(ctx: RunContext, node: WorkflowNode, key: string, extra: Vars): Promise<string> {
  const before = ctx.done.get(key);
  if (before && FINISHED.has(before.status)) {
    recall(ctx, node, before);
    return before.exit;
  }
  await checkControl(ctx.runId, ctx.signal);
  const config = node.config ?? {};
  const vars = varsFor(ctx, extra);
  const record = await openStep(ctx, node, key, inputOf(config, vars));
  const step: StepContext = { ctx, node, key, step: record, vars, config };
  if (before?.in_flight && !REPEATABLE.has(node.kind)) {
    await closeStep(ctx, record, { status: 'INTERRUPTED', error_code: 'INTERRUPTED', error_message: 'The server restarted while this change was going out, so it may or may not have happened. Check it, then retry or skip this step.' });
    throw Object.assign(new WorkflowStepError('INTERRUPTED', record.error_message), { nodeId: node.id });
  }
  try {
    const outcome = await attempt(step, 0);
    const exit = emptyExit(node, config, outcome);
    const state = node.kind === 'end' && ctx.ended ? { state: { message: ctx.ended.message, failed: ctx.ended.failed } } : {};
    await closeStep(ctx, record, { ...outcome.record, ...state, status: 'SUCCEEDED', exit, output: outcome.output ?? null, no_output: isEmptyResult(outcome.output), error_code: '', error_message: '' });
    recall(ctx, node, record);
    return exit;
  } catch (error) {
    if (error instanceof Suspend) {
      await WorkflowStepModel.updateOne({ _id: record._id }, { $set: { status: 'WAITING' } });
      throw error;
    }
    if (error instanceof Halt) throw error;
    return fail(step, asFailure(error, ctx));
  }
}
