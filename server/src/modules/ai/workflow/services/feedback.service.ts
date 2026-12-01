import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { WorkflowImprovementModel, WorkflowModel, WorkflowRatingModel, type IWorkflowImprovement, type IWorkflowRating } from '../models/workflow.model';
import type { ImprovementStatus } from '../workflow.constants';
import { findWorkflow } from './definitions.service';
import { findRun } from './runs.service';
import { parseInput } from './settings.service';

/** What people think of a workflow, and the suggestions made from it. */

const ratingInput = z.object({
  workflow_id: z.string(),
  run_id: z.string().nullish(),
  stars: z.number().int().min(1, 'Give 1 to 5 stars').max(5, 'Give 1 to 5 stars'),
  comment: z.string().trim().max(1000, 'The comment can be 1000 characters at most').nullish(),
});

/** One rating per person per run; rating again replaces it. */
export async function rateWorkflow(raw: unknown, actor: AuthUser): Promise<IWorkflowRating> {
  const input = parseInput(ratingInput, raw);
  const workflow = await findWorkflow(input.workflow_id);
  const runId = input.run_id ?? '';
  if (runId && String((await findRun(runId)).workflow_id) !== String(workflow._id)) throw new GraphQLError('This run belongs to another workflow', { extensions: { code: 'BAD_USER_INPUT' } });
  const key = { workflow_id: workflow._id, user_id: actor.id, run_id: runId };
  const before = await WorkflowRatingModel.findOneAndUpdate(key, { $set: { stars: input.stars, comment: input.comment ?? '' } }, { upsert: true, setDefaultsOnInsert: true });
  await WorkflowModel.updateOne({ _id: workflow._id }, { $inc: { rating_sum: input.stars - (before?.stars ?? 0), rating_count: before ? 0 : 1 } });
  return WorkflowRatingModel.findOne(key).orFail();
}

export const improvementsOf = async (workflowId: string): Promise<IWorkflowImprovement[]> => {
  const workflow = await findWorkflow(workflowId);
  return WorkflowImprovementModel.find({ workflow_id: workflow._id }).sort({ created_at: -1 }).limit(50);
};

export async function setImprovementStatus(id: string, status: ImprovementStatus, actor: AuthUser): Promise<IWorkflowImprovement> {
  const saved = Types.ObjectId.isValid(id) ? await WorkflowImprovementModel.findByIdAndUpdate(id, { $set: { status, decided_by: actor.id } }, { new: true, runValidators: true }) : null;
  if (!saved) throw new GraphQLError('This suggestion is not there any more', { extensions: { code: 'NOT_FOUND' } });
  return saved;
}
