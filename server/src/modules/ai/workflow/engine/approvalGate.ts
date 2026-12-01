import { WorkflowApprovalModel, type IWorkflowApproval } from '../models/workflowControl.model';
import { notifyApproval } from '../services/notify';
import { WorkflowStepError, type ApprovalKind } from '../workflow.constants';
import type { RunContext } from './context';
import { Suspend } from './signals';

/**
 * Asks a person once and waits. Asking again (the run carries on after every
 * answer) finds the same request, so a person is never asked twice and what
 * runs is exactly what they read.
 */

export interface ApprovalRequest {
  key: string;
  nodeId: string;
  kind: ApprovalKind;
  title: string;
  message: string;
  tool?: string;
  risk?: string;
  args?: unknown;
  options?: { key: string; label: string }[];
  hours?: number;
}

const HOUR_MS = 3_600_000;

async function open(ctx: RunContext, request: ApprovalRequest): Promise<IWorkflowApproval> {
  const hours = request.hours ?? ctx.settings.approval_hours;
  const created = await WorkflowApprovalModel.create({
    run_id: ctx.run._id,
    workflow_id: ctx.workflow._id,
    workflow_name: ctx.workflow.name,
    node_id: request.nodeId,
    step_key: request.key,
    kind: request.kind,
    title: request.title.slice(0, 300),
    message: request.message.slice(0, 4000),
    tool: request.tool ?? '',
    risk: request.risk ?? '',
    args: request.args ?? null,
    options: request.options ?? [],
    expires_at: new Date(Date.now() + hours * HOUR_MS),
  });
  await notifyApproval(created, ctx.settings);
  return created;
}

/** The decided request, or the run waits here. */
export async function awaitApproval(ctx: RunContext, request: ApprovalRequest): Promise<IWorkflowApproval> {
  const existing = await WorkflowApprovalModel.findOne({ run_id: ctx.run._id, step_key: request.key });
  const approval = existing ?? (await open(ctx, request));
  if (approval.status === 'PENDING') throw new Suspend('APPROVAL', approval.expires_at);
  return approval;
}

/** The same for a change: anything but a yes is a failed step. */
export async function awaitChangeApproval(ctx: RunContext, request: ApprovalRequest): Promise<IWorkflowApproval> {
  const approval = await awaitApproval(ctx, request);
  if (approval.status === 'APPROVED') return approval;
  const why = approval.note ? ` ${approval.note}` : '';
  throw new WorkflowStepError(approval.status, approval.status === 'EXPIRED' ? 'Nobody approved this in time.' : `A person rejected this.${why}`);
}
