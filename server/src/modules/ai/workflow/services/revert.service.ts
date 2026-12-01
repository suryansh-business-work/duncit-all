import { GraphQLError } from 'graphql';
import type { AuthUser } from '@context';
import { getCatalog } from '@microservices/mcp/catalog/catalog';
import { META_CONFIRM, META_GUARD, META_PARAMS, META_REASON } from '@microservices/mcp/mcp.constants';
import { runToolCall, type CallSession } from '@microservices/mcp/execute/pipeline';
import type { GraphQLTool, McpTool } from '@microservices/mcp/tools/tool.types';
import { rollbackPlanFor } from '@modules/ai/askDuncit/actions/askDuncit.rollback';
import { inSequence } from '@utils/in-sequence';
import { buildRunSession } from '../engine/session';
import { ownArgs } from '../engine/toolCall';
import { asText, isEmpty, readPath, renderValue } from '../graph/values';
import { WorkflowRunModel, WorkflowStepModel, type IWorkflowRun, type IWorkflowStep } from '../models/workflowRun.model';
import { ENDED_RUN_STATUSES, type RevertStatus } from '../workflow.constants';
import { findRun } from './runs.service';

/**
 * Taking back what a run changed, newest first, as the person who asks. Only
 * where an exact way back is known: the step says one, Duncit knows one, or
 * what was created can be deleted by the id the tool answered. Everything else
 * is said to be impossible rather than guessed at.
 */

export interface UndoPlan {
  step: IWorkflowStep;
  /** Null: there is no way back. */
  tool: McpTool | null;
  args: Record<string, unknown>;
  message: string;
}

const META: readonly string[] = META_PARAMS;
const NO_WAY_BACK = 'There is no exact way back for this change.';

const requiredArgs = (tool: McpTool): string[] => (tool.inputSchema.required ?? []).filter((key) => !META.includes(key));

function mutationFor(field: string): GraphQLTool | null {
  const found = getCatalog().tools.find((tool) => tool.source === 'graphql' && tool.kind === 'MUTATION' && tool.field === field);
  return (found as GraphQLTool | undefined) ?? null;
}

/** What the step was really called with. */
function calledWith(step: IWorkflowStep): Record<string, unknown> {
  const input = (step.input ?? {}) as Record<string, unknown>;
  return ownArgs(step.kind === 'agent_action' ? input : input.args);
}

/** The id of what was made: the result's own, or the one record it holds. */
function createdId(output: unknown): string {
  for (const path of ['id', '_id', 'doc_id']) {
    const id = asText(readPath(output, path));
    if (id) return id;
  }
  if (output && typeof output === 'object' && !Array.isArray(output)) {
    const inner = Object.values(output).filter((value) => value && typeof value === 'object' && !Array.isArray(value));
    if (inner.length === 1) return asText(readPath(inner[0], 'id'));
  }
  return '';
}

/** `createX` → `deleteX`, `addX` → `removeX`, when that takes just the id of what was made. */
function inverseOfCreate(field: string, output: unknown): { tool: McpTool; args: Record<string, unknown> } | null {
  const made = /^(create|add)([A-Z]\w*)$/.exec(field);
  const id = createdId(output);
  if (!made || !id) return null;
  for (const verb of made[1] === 'create' ? ['delete', 'remove'] : ['remove', 'delete']) {
    const tool = mutationFor(`${verb}${made[2]}`);
    const required = tool ? requiredArgs(tool) : [];
    if (tool && required.length === 1 && /id$/i.test(required[0])) return { tool, args: { [required[0]]: id } };
  }
  return null;
}

function planFor(run: IWorkflowRun, step: IWorkflowStep): UndoPlan {
  const none = (message = NO_WAY_BACK): UndoPlan => ({ step, tool: null, args: {}, message });
  const { byName } = getCatalog();
  const node = run.graph.nodes.find((one) => one.id === step.node_id);
  const args = calledWith(step);
  const own = step.kind === 'tool' ? asText(node?.config.undo_tool) : '';
  if (own) {
    const tool = byName.get(own);
    if (!tool) return none(`There is no tool called ${own}.`);
    return { step, tool, args: ownArgs(renderValue(node?.config.undo_args ?? {}, { output: step.output, args, item: null })), message: '' };
  }
  const tool = byName.get(step.tool);
  if (tool?.source !== 'graphql') return none();
  const known = rollbackPlanFor(tool.field, args);
  const inverse = known ? mutationFor(known.field) : null;
  if (known && inverse) return { step, tool: inverse, args: known.args, message: '' };
  const deletion = inverseOfCreate(tool.field, step.output);
  return deletion ? { step, ...deletion, message: '' } : none();
}

/** The steps that changed something and were not taken back yet, newest first. */
async function changedSteps(run: IWorkflowRun): Promise<IWorkflowStep[]> {
  const steps = await WorkflowStepModel.find({ run_id: run._id, changed: true, kind: { $ne: 'ai_agent' }, status: 'SUCCEEDED' }).sort({ finished_at: -1 });
  return steps.filter((step) => step.revert?.status !== 'REVERTED');
}

export async function revertPlan(runId: string): Promise<UndoPlan[]> {
  const run = await findRun(runId);
  return (await changedSteps(run)).map((step) => planFor(run, step));
}

async function takeBack(session: CallSession, run: IWorkflowRun, plan: UndoPlan): Promise<boolean> {
  const record = (status: 'REVERTED' | 'FAILED' | 'NOT_POSSIBLE', message: string) =>
    WorkflowStepModel.updateOne({ _id: plan.step._id }, { $set: { revert: { status, tool: plan.tool?.name ?? '', message: message.slice(0, 1000), at: new Date() } } });
  if (!plan.tool) {
    await record('NOT_POSSIBLE', plan.message);
    return false;
  }
  const call: Record<string, unknown> = { ...plan.args, [META_GUARD]: 'block', [META_REASON]: `Taking back a change of workflow "${run.workflow_name}"`.slice(0, 500) };
  if (plan.tool.confirm) call[META_CONFIRM] = true;
  const { outcome } = await runToolCall(session, plan.tool.name, call, { viaGateway: true });
  await record(outcome.ok ? 'REVERTED' : 'FAILED', outcome.ok ? '' : (outcome.error?.message ?? 'It could not be taken back.'));
  return outcome.ok;
}

function resultOf(total: number, reverted: number): RevertStatus {
  if (reverted === total) return 'REVERTED';
  return reverted > 0 ? 'PARTIAL' : 'FAILED';
}

/** The person's own permissions decide, not the run's. */
export async function revertRun(runId: string, actor: AuthUser): Promise<IWorkflowRun> {
  const run = await findRun(runId);
  if (!ENDED_RUN_STATUSES.includes(run.status)) throw new GraphQLError('Stop the run before taking its changes back', { extensions: { code: 'BAD_USER_INPUT' } });
  const plans = await revertPlan(runId);
  if (isEmpty(plans)) throw new GraphQLError('This run has no changes to take back', { extensions: { code: 'BAD_USER_INPUT' } });
  const session = await buildRunSession(actor, () => false);
  const done = await inSequence(plans, (plan) => takeBack(session, run, plan));
  const status = resultOf(plans.length, done.filter(Boolean).length);
  const saved = await WorkflowRunModel.findByIdAndUpdate(run._id, { $set: { revert_status: status, reverted_by: actor.id, reverted_at: new Date() } }, { new: true });
  return saved ?? run;
}
