import { runToolCall } from '@microservices/mcp/execute/pipeline';
import { META_CONFIRM, META_GUARD, META_PARAMS, META_REASON, REASON_MAX_LENGTH } from '@microservices/mcp/mcp.constants';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import { refusalFor, REFUSAL_MESSAGES } from '@microservices/mcp/catalog/visibility';
import { WorkflowStepModel } from '../models/workflowRun.model';
import { WorkflowStepError } from '../workflow.constants';
import { awaitChangeApproval } from './approvalGate';
import { isRisky, needsApproval } from './approvalRules';
import type { RunContext } from './context';
import { changesData, workflowRefusal } from './tools';

/**
 * One Duncit tool, run as the person through the MCP pipeline: the resolver's
 * own permission check, argument validation, the injection guard, history,
 * audit rows and one line in the MCP activity log. A change first passes the
 * approval rules; in a TEST run it is only described.
 *
 * The mcp_* parameters are this file's, never a workflow's or a model's.
 */

export interface ToolCallRequest {
  nodeId: string;
  /** The place in the run; approvals and the in-flight mark hang on it. */
  key: string;
  name: string;
  args: Record<string, unknown>;
  reason: string;
}

export interface ToolCallResult {
  output: unknown;
  tool: McpTool;
  args: Record<string, unknown>;
  changed: boolean;
  simulated: boolean;
  approvalId: string;
}

const META: readonly string[] = META_PARAMS;
const DENIED = new Set(['FORBIDDEN', 'UNAUTHENTICATED', 'NO_PORTAL_ACCESS', 'DISABLED', 'READ_ONLY_CONNECTION', 'WRITES_DISABLED']);
const RETRYABLE = new Set(['INTERNAL', 'RATE_LIMITED', 'GRAPHQL_ERROR', 'INTERNAL_SERVER_ERROR']);

export function ownArgs(args: unknown): Record<string, unknown> {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return {};
  return Object.fromEntries(Object.entries(args).filter(([key, value]) => !META.includes(key) && value !== undefined));
}

/** The tool, when this run may use it right now. */
export function resolveTool(ctx: RunContext, name: string): McpTool {
  const tool = ctx.session.catalog.byName.get(name);
  if (!tool) throw new WorkflowStepError('UNKNOWN_TOOL', `There is no tool called ${name}.`);
  const refused = workflowRefusal(tool, ctx.settings);
  if (refused) throw new WorkflowStepError('REFUSED', refused);
  const refusal = refusalFor(tool, { user: ctx.user, scopes: ctx.session.scopes, settings: ctx.session.settings });
  if (refusal) throw new WorkflowStepError(refusal, REFUSAL_MESSAGES[refusal]);
  return tool;
}

const reasonFor = (ctx: RunContext, reason: string): string => `Workflow "${ctx.workflow.name}": ${reason || 'a step of the workflow'}`.slice(0, REASON_MAX_LENGTH);

async function approvedArgs(ctx: RunContext, tool: McpTool, request: ToolCallRequest, args: Record<string, unknown>) {
  const asks = needsApproval({ tool, mode: ctx.workflow.approval_mode, nodeId: request.nodeId, trusted: ctx.workflow.trusted_steps, alwaysAsk: ctx.settings.always_ask_categories });
  if (!asks) return { args, approvalId: '' };
  const approval = await awaitChangeApproval(ctx, {
    key: request.key,
    nodeId: request.nodeId,
    kind: 'CHANGE',
    title: tool.title,
    message: request.reason,
    tool: tool.name,
    risk: isRisky(tool) ? 'DESTRUCTIVE' : tool.risk,
    args,
  });
  // What runs is exactly what the person read, not what the step would say now.
  return { args: ownArgs(approval.args), approvalId: String(approval._id) };
}

export async function callTool(ctx: RunContext, request: ToolCallRequest): Promise<ToolCallResult> {
  const tool = resolveTool(ctx, request.name);
  const asked = ownArgs(request.args);
  const changed = changesData(tool);
  if (changed && ctx.run.mode === 'TEST') {
    return { output: { simulated: true, tool: tool.name, title: tool.title, would_run_with: asked }, tool, args: asked, changed: false, simulated: true, approvalId: '' };
  }
  const { args, approvalId } = changed ? await approvedArgs(ctx, tool, request, asked) : { args: asked, approvalId: '' };
  const call: Record<string, unknown> = { ...args, [META_GUARD]: 'block' };
  if (changed) call[META_REASON] = reasonFor(ctx, request.reason);
  // Either a person approved it, or the rules above say a person already did.
  if (tool.confirm) call[META_CONFIRM] = true;
  if (changed) await WorkflowStepModel.updateOne({ run_id: ctx.run._id, key: request.key }, { $set: { in_flight: true, tool: tool.name, risk: tool.risk } });
  const { outcome } = await runToolCall(ctx.session, tool.name, call, { viaGateway: true });
  if (!outcome.ok) {
    const code = outcome.error?.code ?? 'ERROR';
    // Refused before anything ran: nothing is in flight. Anything else may have happened.
    await WorkflowStepModel.updateOne({ run_id: ctx.run._id, key: request.key }, { $set: { in_flight: false } });
    throw new WorkflowStepError(DENIED.has(code) ? 'DENIED' : code, outcome.error?.message ?? 'The tool failed.', !changed && RETRYABLE.has(code));
  }
  return { output: outcome.data ?? null, tool, args, changed, simulated: false, approvalId };
}
