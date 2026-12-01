import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { WorkflowLessonModel, type IWorkflowLesson } from '../models/workflowControl.model';
import { WorkflowModel } from '../models/workflow.model';
import { parseInput } from './settings.service';

/** What to do next time: told to every AI decision a lesson applies to. */

const MAX_LESSONS = 20;

export const lessonInput = z.object({
  workflow_id: z.string().trim().nullish(),
  node_id: z.string().trim().max(40).nullish(),
  text: z.string().trim().min(5, 'Write the lesson in at least 5 characters').max(1000, 'A lesson can be 1000 characters at most'),
  active: z.boolean().nullish(),
});

export async function lessonsFor(workflowId: string, nodeId: string): Promise<IWorkflowLesson[]> {
  const lessons = await WorkflowLessonModel.find({ active: true, workflow_id: { $in: ['', workflowId] }, node_id: { $in: ['', nodeId] } })
    // The closest first: this step's, this workflow's, then everybody's.
    .sort({ node_id: -1, workflow_id: -1, updated_at: -1 })
    .limit(MAX_LESSONS);
  if (lessons.length) await WorkflowLessonModel.updateMany({ _id: { $in: lessons.map((lesson) => lesson._id) } }, { $inc: { used_count: 1 } });
  return lessons;
}

const notFound = () => new GraphQLError('This lesson is not there any more', { extensions: { code: 'NOT_FOUND' } });

export async function saveLesson(id: string | null, raw: unknown, actor: AuthUser, decisionId = ''): Promise<IWorkflowLesson> {
  const input = parseInput(lessonInput, raw);
  const workflowId = input.workflow_id ?? '';
  if (workflowId && (!Types.ObjectId.isValid(workflowId) || !(await WorkflowModel.exists({ _id: workflowId })))) {
    throw new GraphQLError('This workflow is not there any more', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const set = { workflow_id: workflowId, node_id: input.node_id ?? '', text: input.text, active: input.active ?? true };
  if (!id) return WorkflowLessonModel.create({ ...set, decision_id: decisionId, created_by: actor.id });
  const saved = Types.ObjectId.isValid(id) ? await WorkflowLessonModel.findByIdAndUpdate(id, { $set: set }, { new: true }) : null;
  if (!saved) throw notFound();
  return saved;
}

export async function deleteLesson(id: string): Promise<boolean> {
  const removed = Types.ObjectId.isValid(id) ? await WorkflowLessonModel.findByIdAndDelete(id) : null;
  if (!removed) throw notFound();
  return true;
}

const TABLE: TableEntityConfig = {
  searchFields: ['text'],
  sortFields: { text: 'text', active: 'active', used_count: 'used_count', created_at: 'created_at', updated_at: 'updated_at' },
  filterFields: {
    workflow_id: { path: 'workflow_id', type: 'enum' },
    active: { path: 'active', type: 'boolean' },
    used_count: { path: 'used_count', type: 'number' },
    created_at: { path: 'created_at', type: 'date' },
  },
  defaultSort: { updated_at: -1 },
};

export const lessonsTable = (query: TableQueryInput | null | undefined) => runTableQuery<IWorkflowLesson>(WorkflowLessonModel, {}, query, TABLE);
