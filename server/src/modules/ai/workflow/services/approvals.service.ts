import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { wakeRun } from '../engine/dispatch';
import { WorkflowApprovalModel, type IWorkflowApproval } from '../models/workflowControl.model';
import { parseInput } from './settings.service';

/** A person's answer to what a run asked. Never an AI's: the resolver refuses a call that came over MCP. */

const decisionInput = z.object({
  approve: z.boolean(),
  choice: z.string().trim().max(60).nullish(),
  note: z.string().trim().max(1000, 'The note can be 1000 characters at most').nullish(),
});

const refuse = (message: string, code: string) => new GraphQLError(message, { extensions: { code } });

export async function decideApproval(id: string, raw: unknown, actor: AuthUser): Promise<IWorkflowApproval> {
  const input = parseInput(decisionInput, raw);
  const approval = Types.ObjectId.isValid(id) ? await WorkflowApprovalModel.findById(id) : null;
  if (!approval) throw refuse('This request is not there any more', 'NOT_FOUND');
  const asksWhich = approval.kind === 'DECISION' && input.approve;
  if (asksWhich && !approval.options.some((option) => option.key === input.choice)) throw refuse('Choose one of the options', 'BAD_USER_INPUT');
  // The first answer counts, however many people press at once.
  const decided = await WorkflowApprovalModel.findOneAndUpdate(
    { _id: approval._id, status: 'PENDING', expires_at: { $gt: new Date() } },
    { $set: { status: input.approve ? 'APPROVED' : 'REJECTED', choice: asksWhich ? input.choice : '', note: input.note ?? '', decided_by: actor.id, decided_at: new Date() } },
    { new: true }
  );
  if (!decided) throw refuse('This request was already answered, or has expired', 'CONFLICT');
  await wakeRun(String(decided.run_id));
  return decided;
}

const TABLE: TableEntityConfig = {
  searchFields: ['workflow_name', 'title', 'message', 'tool', 'note'],
  sortFields: { workflow_name: 'workflow_name', title: 'title', kind: 'kind', status: 'status', expires_at: 'expires_at', decided_at: 'decided_at', created_at: 'created_at' },
  filterFields: {
    workflow_id: { path: 'workflow_id', type: 'enum' },
    run_id: { path: 'run_id', type: 'enum' },
    kind: { path: 'kind', type: 'enum' },
    status: { path: 'status', type: 'enum' },
    risk: { path: 'risk', type: 'enum' },
    expires_at: { path: 'expires_at', type: 'date' },
    created_at: { path: 'created_at', type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const approvalsTable = (query: TableQueryInput | null | undefined) => runTableQuery<IWorkflowApproval>(WorkflowApprovalModel, {}, query, TABLE);
