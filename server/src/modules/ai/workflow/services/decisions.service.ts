import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { RunContext } from '../engine/context';
import { WorkflowDecisionModel, type IWorkflowDecision } from '../models/workflowControl.model';
import type { DecisionKind, DecisionMaker } from '../workflow.constants';
import { saveLesson } from './lessons.service';
import { parseInput } from './settings.service';

/** Every choice AI made by itself, and what a person later said about it. */

export interface DecisionEntry {
  ctx: RunContext;
  nodeId: string;
  key: string;
  kind: DecisionKind;
  question: string;
  options: string[];
  choice: string;
  label: string;
  reasoning: string;
  confidence: number | null;
  madeBy: DecisionMaker;
  model: string;
}

export async function logDecision(entry: DecisionEntry): Promise<string> {
  const { ctx } = entry;
  const created = await WorkflowDecisionModel.create({
    run_id: ctx.run._id,
    workflow_id: ctx.workflow._id,
    workflow_name: ctx.workflow.name,
    node_id: entry.nodeId,
    step_key: entry.key,
    kind: entry.kind,
    question: entry.question.slice(0, 2000),
    options: entry.options,
    choice: entry.choice,
    choice_label: entry.label,
    reasoning: entry.reasoning.slice(0, 4000),
    confidence: entry.confidence,
    made_by: entry.madeBy,
    ai_model: entry.model,
    mode: ctx.run.mode,
  });
  return String(created._id);
}

const reviewInput = z
  .object({
    verdict: z.enum(['CORRECT', 'WRONG']),
    better_choice: z.string().trim().max(500).nullish(),
    lesson: z.string().trim().max(1000).nullish(),
    /** The lesson is for every workflow, not only this one. */
    everywhere: z.boolean().nullish(),
  })
  .refine((input) => input.verdict === 'CORRECT' || Boolean(input.better_choice || input.lesson), { path: ['lesson'], message: 'Say what should have been done, or what to do next time' });

/** A person's verdict. A lesson is what the next decisions are told. */
export async function reviewDecision(id: string, raw: unknown, actor: AuthUser): Promise<IWorkflowDecision> {
  const input = parseInput(reviewInput, raw);
  const decision = Types.ObjectId.isValid(id) ? await WorkflowDecisionModel.findById(id) : null;
  if (!decision) throw new GraphQLError('This decision is not there any more', { extensions: { code: 'NOT_FOUND' } });
  const better = input.better_choice ?? '';
  const lesson = input.lesson || (input.verdict === 'WRONG' && better ? `When asked "${decision.question.slice(0, 200)}", "${decision.choice_label}" was wrong. Do this instead: ${better}` : '');
  decision.verdict = input.verdict;
  decision.better_choice = better;
  decision.reviewed_by = actor.id;
  decision.reviewed_at = new Date();
  if (lesson) {
    const scope = input.everywhere ? { workflow_id: '', node_id: '' } : { workflow_id: String(decision.workflow_id), node_id: decision.kind === 'DECISION' ? decision.node_id : '' };
    const saved = await saveLesson(decision.lesson_id || null, { ...scope, text: lesson.slice(0, 1000) }, actor, String(decision._id));
    decision.lesson = lesson.slice(0, 1000);
    decision.lesson_id = String(saved._id);
  }
  return decision.save();
}

const TABLE: TableEntityConfig = {
  searchFields: ['workflow_name', 'question', 'choice_label', 'choice', 'reasoning', 'lesson'],
  sortFields: { workflow_name: 'workflow_name', choice_label: 'choice_label', confidence: 'confidence', verdict: 'verdict', created_at: 'created_at' },
  filterFields: {
    workflow_id: { path: 'workflow_id', type: 'enum' },
    run_id: { path: 'run_id', type: 'enum' },
    kind: { path: 'kind', type: 'enum' },
    made_by: { path: 'made_by', type: 'enum' },
    verdict: { path: 'verdict', type: 'enum' },
    mode: { path: 'mode', type: 'enum' },
    confidence: { path: 'confidence', type: 'number' },
    created_at: { path: 'created_at', type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const decisionsTable = (query: TableQueryInput | null | undefined) => runTableQuery<IWorkflowDecision>(WorkflowDecisionModel, {}, query, TABLE);
