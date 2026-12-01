import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { rankTools } from '@modules/ai/askDuncit/mcp/askDuncit.search';
import { MCP_CATEGORIES, categoryLabel } from '@microservices/mcp/catalog/categories';
import { categoriesOf } from '@microservices/mcp/catalog/self-service';
import type { TableQueryInput } from '@utils/table-query';
import { toolBoxFor } from '../engine/tools';
import { NODE_KINDS, RULE_OPERATORS } from '../graph/nodeKinds';
import { PIPE_NAMES } from '../graph/values';
import { WorkflowModel, WorkflowRatingModel, type IWorkflow, type IWorkflowImprovement, type IWorkflowRating } from '../models/workflow.model';
import { WorkflowScheduleModel, type IWorkflowApproval, type IWorkflowDecision, type IWorkflowLesson, type IWorkflowSchedule } from '../models/workflowControl.model';
import { WorkflowStepModel, type IWorkflowRun } from '../models/workflowRun.model';
import { approvalsTable } from '../services/approvals.service';
import { decisionsTable } from '../services/decisions.service';
import { versionsOf, workflowsTable } from '../services/definitions.service';
import { improvementsOf } from '../services/feedback.service';
import { dashboard, nodeExecutions, nodeStats, workflowInsights } from '../services/insights.service';
import { lessonsTable } from '../services/lessons.service';
import { namesOf } from '../services/people';
import { revertPlan } from '../services/revert.service';
import { runsTable } from '../services/runs.service';
import { schedulesTable } from '../services/schedules.service';
import { getWorkflowSettings, type WorkflowSettings } from '../services/settings.service';
import { findTemplate, WORKFLOW_TEMPLATES, type WorkflowTemplate } from '../services/templates';
import * as map from './workflow.mappers';

/** What the API answers, with the names its ids stand for read once per page. */

export interface TableArgs {
  query?: TableQueryInput | null;
}

interface Page<T> {
  docs: T[];
  total: number;
  page: number;
  page_size: number;
}

const pageOf = <T, R>(page: Page<T>, rows: R[]) => ({ rows, total: page.total, page: page.page, page_size: page.page_size });

const iso = (date: Date | null | undefined): string | null => (date ? date.toISOString() : null);

async function labelsOf(ids: readonly string[]): Promise<ReadonlyMap<string, map.WorkflowLabel>> {
  const valid = [...new Set(ids)].filter((id) => Types.ObjectId.isValid(id));
  if (!valid.length) return new Map();
  const rows = await WorkflowModel.find({ _id: { $in: valid } }).select('name status').lean();
  return new Map(rows.map((row) => [String(row._id), { name: row.name, status: row.status }]));
}

export async function workflowOut(workflow: IWorkflow) {
  return map.workflowPub(workflow, await namesOf([workflow.owner_id, ...workflow.trusted_steps.map((step) => step.by)]));
}

async function nextRunsOf(ids: readonly Types.ObjectId[]): Promise<ReadonlyMap<string, Date>> {
  const rows = await WorkflowScheduleModel.aggregate<{ _id: Types.ObjectId; next: Date }>([
    { $match: { workflow_id: { $in: [...ids] }, enabled: true, next_run_at: { $ne: null } } },
    { $group: { _id: '$workflow_id', next: { $min: '$next_run_at' } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.next]));
}

export async function workflowsTableOut(query: TableArgs['query']) {
  const page = await workflowsTable(query);
  const [names, next] = await Promise.all([namesOf(page.docs.map((doc) => doc.owner_id)), nextRunsOf(page.docs.map((doc) => doc._id))]);
  return pageOf(page, page.docs.map((doc) => map.rowPub(doc, names, next)));
}

export const nodeKindsOut = () => ({ kinds: NODE_KINDS.map(map.kindPub), rule_operators: RULE_OPERATORS, pipes: PIPE_NAMES });

export interface ToolSearch {
  search?: string | null;
  category?: string | null;
  page?: number | null;
  page_size?: number | null;
}

export async function toolsOut(args: ToolSearch, actor: AuthUser) {
  const box = await toolBoxFor(actor);
  const inCategory = args.category ? box.usable.filter((tool) => categoriesOf(tool).some((category) => category === args.category)) : box.usable;
  const found = args.search?.trim() ? rankTools(inCategory, args.search, 200).map(({ tool }) => tool) : inCategory;
  const size = Math.min(Math.max(args.page_size ?? 25, 1), 100);
  const from = (Math.max(args.page ?? 1, 1) - 1) * size;
  return { tools: found.slice(from, from + size).map((tool) => map.toolPub(tool, box.settings, false)), total: found.length };
}

export async function toolOut(name: string, actor: AuthUser) {
  const box = await toolBoxFor(actor);
  const tool = box.byName.get(name);
  if (!tool) throw new GraphQLError('There is no such tool for you', { extensions: { code: 'NOT_FOUND' } });
  return map.toolPub(tool, box.settings, true);
}

export async function toolCategoriesOut(actor: AuthUser) {
  const { usable } = await toolBoxFor(actor);
  return MCP_CATEGORIES.map(({ key }) => ({ key, label: categoryLabel(key), count: usable.filter((tool) => categoriesOf(tool).includes(key)).length })).filter((row) => row.count > 0);
}

export function templateOrFail(key: string): WorkflowTemplate {
  const template = findTemplate(key);
  if (!template) throw new GraphQLError('There is no such template', { extensions: { code: 'NOT_FOUND' } });
  return template;
}

export const templatesOut = () => WORKFLOW_TEMPLATES.map(map.templatePub);

export async function versionsOut(workflowId: string) {
  const versions = await versionsOf(workflowId);
  const names = await namesOf(versions.map((version) => version.created_by));
  return versions.map((version) => map.versionPub(version, names));
}

export async function nodeStatsOut(workflowId: string) {
  return (await nodeStats(workflowId)).map((row) => ({ ...row, tokens_used: row.tokens, max_ms: row.max_ms ?? null, last_at: iso(row.last_at) }));
}

export async function nodeExecutionsOut(workflowId: string, nodeId: string, limit: number | null | undefined) {
  return (await nodeExecutions(workflowId, nodeId, limit)).map((step) => map.stepPub(step));
}

export async function insightsOut(workflowId: string, days: number | null | undefined) {
  const insights = await workflowInsights(workflowId, days);
  const names = await namesOf(insights.ratings.map((rating) => rating.user_id));
  return { ...insights, ratings: insights.ratings.map((rating) => map.ratingPub(rating, names)) };
}

export const improvementRow = map.improvementPub;
export const improvementRows = (rows: readonly IWorkflowImprovement[]) => rows.map(map.improvementPub);
export const improvementsOut = async (workflowId: string) => improvementRows(await improvementsOf(workflowId));

export async function runsTableOut(query: TableArgs['query']) {
  const page = await runsTable(query);
  const names = await namesOf(page.docs.map((run) => run.started_by));
  return pageOf(page, page.docs.map((run) => map.runRowPub(run, names)));
}

export async function runOut(run: IWorkflowRun, _actor: AuthUser) {
  return map.runPub(run, await namesOf([run.started_by, run.run_as, run.reverted_by]));
}

const MAX_STEPS = 600;

export async function stepsOut(runId: string) {
  const steps = await WorkflowStepModel.find({ run_id: runId }).sort({ started_at: 1, _id: 1 }).limit(MAX_STEPS).select('-state');
  return steps.map((step) => map.stepPub(step));
}

export async function stepOut(id: string) {
  const step = Types.ObjectId.isValid(id) ? await WorkflowStepModel.findById(id).select('-state') : null;
  if (!step) throw new GraphQLError('This step is not there any more', { extensions: { code: 'NOT_FOUND' } });
  return map.stepPub(step, 200_000);
}

export async function myRating(runId: string, actor: AuthUser): Promise<number | null> {
  return (await WorkflowRatingModel.findOne({ run_id: runId, user_id: actor.id }).select('stars').lean())?.stars ?? null;
}

export const revertPlanOut = async (runId: string) => (await revertPlan(runId)).map(map.undoPub);

async function schedulesOut(rows: readonly IWorkflowSchedule[]) {
  const [names, labels] = await Promise.all([namesOf(rows.map((row) => row.created_by)), labelsOf(rows.map((row) => String(row.workflow_id)))]);
  return rows.map((row) => map.schedulePub(row, names, labels));
}

export const scheduleOut = async (schedule: IWorkflowSchedule) => (await schedulesOut([schedule]))[0];

export async function schedulesTableOut(query: TableArgs['query']) {
  const page = await schedulesTable(query);
  return pageOf(page, await schedulesOut(page.docs));
}

async function approvalsOut(rows: readonly IWorkflowApproval[]) {
  const names = await namesOf(rows.map((row) => row.decided_by));
  return rows.map((row) => map.approvalPub(row, names));
}

export const approvalOut = async (approval: IWorkflowApproval) => (await approvalsOut([approval]))[0];

export async function approvalsTableOut(query: TableArgs['query']) {
  const page = await approvalsTable(query);
  return pageOf(page, await approvalsOut(page.docs));
}

async function decisionsOut(rows: readonly IWorkflowDecision[]) {
  const names = await namesOf(rows.map((row) => row.reviewed_by));
  return rows.map((row) => map.decisionPub(row, names));
}

export const decisionOut = async (decision: IWorkflowDecision) => (await decisionsOut([decision]))[0];

export async function decisionsTableOut(query: TableArgs['query']) {
  const page = await decisionsTable(query);
  return pageOf(page, await decisionsOut(page.docs));
}

async function lessonsOut(rows: readonly IWorkflowLesson[]) {
  const [names, labels] = await Promise.all([namesOf(rows.map((row) => row.created_by)), labelsOf(rows.map((row) => row.workflow_id))]);
  return rows.map((row) => map.lessonPub(row, names, labels));
}

export const lessonOut = async (lesson: IWorkflowLesson) => (await lessonsOut([lesson]))[0];

export async function lessonsTableOut(query: TableArgs['query']) {
  const page = await lessonsTable(query);
  return pageOf(page, await lessonsOut(page.docs));
}

export const ratingOut = async (rating: IWorkflowRating) => map.ratingPub(rating, await namesOf([rating.user_id]));

export const settingsOut = async (settings: WorkflowSettings) => map.settingsPub(settings, await namesOf([settings.paused_by, settings.updated_by]));

export async function dashboardOut(days: number | null | undefined) {
  const [board, settings] = await Promise.all([dashboard(days), getWorkflowSettings()]);
  const names = await namesOf(board.running.map((run) => run.started_by));
  return {
    ...board,
    waiting: await approvalsOut(board.waiting),
    running: board.running.map((run) => map.runRowPub(run, names)),
    upcoming: await schedulesOut(board.upcoming),
    paused: settings.paused,
  };
}
