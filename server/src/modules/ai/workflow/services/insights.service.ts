import type { PipelineStage, Types } from 'mongoose';
import { getAppTimeZone } from '@utils/app-time';
import { WorkflowModel, WorkflowRatingModel, type IWorkflow } from '../models/workflow.model';
import { WorkflowApprovalModel, WorkflowDecisionModel, WorkflowScheduleModel } from '../models/workflowControl.model';
import { WorkflowRunModel, WorkflowStepModel, type IWorkflowStep } from '../models/workflowRun.model';
import { ACTIVE_RUN_STATUSES } from '../workflow.constants';
import { findWorkflow } from './definitions.service';

/**
 * How workflows do, counted from what really ran. TEST runs are left out.
 * A figure with nothing behind it is null, never 0.
 */

const DAY_MS = 86_400_000;
const LIVE = { mode: 'LIVE' };

export function sinceDays(days: number | null | undefined, now = Date.now()): Date {
  return new Date(now - Math.min(Math.max(Math.round(days ?? 30), 1), 365) * DAY_MS);
}

const ratio = (part: number, whole: number): number | null => (whole > 0 ? part / whole : null);

interface RunTotals {
  runs: number;
  succeeded: number;
  failed: number;
  stopped: number;
  no_output: number;
  tokens: number;
  changes: number;
  tool_calls: number;
  active_ms: number;
}

const countIf = (condition: unknown) => ({ $sum: { $cond: [condition, 1, 0] } });
const RUN_GROUP = {
  runs: { $sum: 1 },
  succeeded: countIf({ $eq: ['$status', 'SUCCEEDED'] }),
  failed: countIf({ $eq: ['$status', 'FAILED'] }),
  stopped: countIf({ $eq: ['$status', 'STOPPED'] }),
  // Nothing to show and nothing changed: the run did no visible work.
  no_output: countIf({ $and: [{ $eq: ['$status', 'SUCCEEDED'] }, '$no_output', { $eq: ['$changes', 0] }] }),
  tokens: { $sum: '$tokens' },
  changes: { $sum: '$changes' },
  tool_calls: { $sum: '$tool_calls' },
  active_ms: { $sum: '$active_ms' },
};
const NOTHING: RunTotals = { runs: 0, succeeded: 0, failed: 0, stopped: 0, no_output: 0, tokens: 0, changes: 0, tool_calls: 0, active_ms: 0 };

const ended = (totals: RunTotals): number => totals.succeeded + totals.failed;

const figures = (totals: RunTotals) => ({
  ...totals,
  tokens_used: totals.tokens,
  success_rate: ratio(totals.succeeded, ended(totals)),
  average_ms: totals.runs ? Math.round(totals.active_ms / totals.runs) : null,
});

async function decisionFigures(match: Record<string, unknown>) {
  const [row] = await WorkflowDecisionModel.aggregate<{ total: number; correct: number; wrong: number }>([
    { $match: { ...match, ...LIVE } },
    { $group: { _id: null, total: { $sum: 1 }, correct: countIf({ $eq: ['$verdict', 'CORRECT'] }), wrong: countIf({ $eq: ['$verdict', 'WRONG'] }) } },
  ]);
  const correct = row?.correct ?? 0;
  const wrong = row?.wrong ?? 0;
  return { total: row?.total ?? 0, correct, wrong, pending: (row?.total ?? 0) - correct - wrong, accuracy: ratio(correct, correct + wrong) };
}

export interface ScoreParts {
  success_rate: number | null;
  useful_rate: number | null;
  rating: number | null;
  decision_accuracy: number | null;
}

const WEIGHTS: Readonly<Record<keyof ScoreParts, number>> = { success_rate: 40, useful_rate: 25, rating: 20, decision_accuracy: 15 };

/** 0 to 100 from what is known; a part nobody measured is left out, not counted as 0. */
export function effectiveness(parts: ScoreParts): number | null {
  const known = (Object.keys(WEIGHTS) as (keyof ScoreParts)[]).filter((key) => parts[key] !== null);
  const weight = known.reduce((sum, key) => sum + WEIGHTS[key], 0);
  if (weight === 0) return null;
  return Math.round((known.reduce((sum, key) => sum + WEIGHTS[key] * (parts[key] ?? 0), 0) / weight) * 100);
}

type Counted = Pick<IWorkflow, 'run_count' | 'success_count' | 'failure_count' | 'empty_count' | 'rating_sum' | 'rating_count'>;

const averageRating = (workflow: Pick<Counted, 'rating_sum' | 'rating_count'>): number | null => ratio(workflow.rating_sum, workflow.rating_count);

export function scoreParts(workflow: Counted, decisionAccuracy: number | null): ScoreParts {
  const rating = averageRating(workflow);
  return {
    success_rate: ratio(workflow.success_count, workflow.success_count + workflow.failure_count),
    useful_rate: ratio(workflow.success_count - workflow.empty_count, workflow.success_count),
    rating: rating === null ? null : rating / 5,
    decision_accuracy: decisionAccuracy,
  };
}

/** How good a workflow is, as its table row shows it. */
export function rowFigures(workflow: Counted & Pick<IWorkflow, 'total_ms'>) {
  return {
    success_rate: ratio(workflow.success_count, workflow.success_count + workflow.failure_count),
    average_ms: workflow.run_count ? Math.round(workflow.total_ms / workflow.run_count) : null,
    rating: averageRating(workflow),
    effectiveness: workflow.run_count ? effectiveness(scoreParts(workflow, null)) : null,
  };
}

const byDay = (match: Record<string, unknown>): PipelineStage[] => [
  { $match: match },
  { $group: { _id: { $dateToString: { date: '$created_at', format: '%Y-%m-%d', timezone: getAppTimeZone() } }, ...RUN_GROUP } },
  { $sort: { _id: 1 } },
];

type DayRow = RunTotals & { _id: string };

const days = (rows: readonly DayRow[]) => rows.map(({ _id, ...row }) => ({ date: _id, runs: row.runs, succeeded: row.succeeded, failed: row.failed, stopped: row.stopped, no_output: row.no_output, average_ms: row.runs ? Math.round(row.active_ms / row.runs) : 0 }));

type TopRow = RunTotals & { _id: Types.ObjectId; name: string };

async function topWorkflows(match: Record<string, unknown>) {
  const rows = await WorkflowRunModel.aggregate<TopRow>([{ $match: match }, { $group: { _id: '$workflow_id', name: { $last: '$workflow_name' }, ...RUN_GROUP } }, { $sort: { runs: -1 } }, { $limit: 8 }]);
  return rows.map((row) => ({ workflow_id: String(row._id), name: row.name, runs: row.runs, failed: row.failed, no_output: row.no_output, success_rate: ratio(row.succeeded, ended(row)) }));
}

type CauseRow = { _id: string; count: number; message: string };

async function failureCauses(match: Record<string, unknown>) {
  const rows = await WorkflowRunModel.aggregate<CauseRow>([
    { $match: { ...match, status: 'FAILED' } },
    { $sort: { created_at: -1 } },
    { $group: { _id: '$error_code', count: { $sum: 1 }, message: { $first: '$error_message' } } },
    { $sort: { count: -1 } },
    { $limit: 6 },
  ]);
  return rows.map((row) => ({ code: row._id || 'UNKNOWN', count: row.count, message: row.message }));
}

export async function dashboard(rangeDays: number | null | undefined) {
  const since = sinceDays(rangeDays);
  const match = { ...LIVE, created_at: { $gte: since }, status: { $ne: 'SKIPPED' } };
  const [totals, dayRows, top, causes, decisions, statuses, waiting, running, upcoming, schedules] = await Promise.all([
    WorkflowRunModel.aggregate<RunTotals>([{ $match: match }, { $group: { _id: null, ...RUN_GROUP } }]),
    WorkflowRunModel.aggregate<DayRow>(byDay(match)),
    topWorkflows(match),
    failureCauses(match),
    decisionFigures({ created_at: { $gte: since } }),
    WorkflowModel.aggregate<{ _id: string; count: number }>([{ $match: { deleted_at: null } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    WorkflowApprovalModel.find({ status: 'PENDING' }).sort({ expires_at: 1 }).limit(10),
    WorkflowRunModel.find({ status: { $in: ACTIVE_RUN_STATUSES } }).sort({ created_at: -1 }).limit(10).select('-graph -output'),
    WorkflowScheduleModel.find({ enabled: true, next_run_at: { $ne: null } }).sort({ next_run_at: 1 }).limit(8),
    WorkflowScheduleModel.countDocuments({ enabled: true }),
  ]);
  const count = (status: string) => statuses.find((row) => row._id === status)?.count ?? 0;
  return {
    totals: figures(totals[0] ?? NOTHING),
    decisions,
    workflows_total: statuses.reduce((sum, row) => sum + row.count, 0),
    workflows_active: count('ACTIVE'),
    workflows_draft: count('DRAFT'),
    workflows_paused: count('PAUSED'),
    schedules_active: schedules,
    approvals_waiting: await WorkflowApprovalModel.countDocuments({ status: 'PENDING' }),
    by_day: days(dayRows),
    top_workflows: top,
    failure_causes: causes,
    waiting,
    running,
    upcoming,
  };
}

/** One workflow: its score and what it is made of, its days, its failures and what people said. */
export async function workflowInsights(id: string, rangeDays: number | null | undefined) {
  const workflow = await findWorkflow(id);
  const since = sinceDays(rangeDays);
  const match = { ...LIVE, workflow_id: workflow._id, created_at: { $gte: since }, status: { $ne: 'SKIPPED' } };
  const [totals, dayRows, causes, decisions, approvals, ratings] = await Promise.all([
    WorkflowRunModel.aggregate<RunTotals>([{ $match: match }, { $group: { _id: null, ...RUN_GROUP } }]),
    WorkflowRunModel.aggregate<DayRow>(byDay(match)),
    failureCauses(match),
    decisionFigures({ workflow_id: workflow._id }),
    WorkflowApprovalModel.aggregate<{ _id: string; count: number }>([{ $match: { workflow_id: workflow._id } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    WorkflowRatingModel.find({ workflow_id: workflow._id }).sort({ created_at: -1 }).limit(20),
  ]);
  const parts = scoreParts(workflow, decisions.accuracy);
  const approvalsOf = (status: string) => approvals.find((row) => row._id === status)?.count ?? 0;
  return {
    totals: figures(totals[0] ?? NOTHING),
    score: workflow.run_count ? effectiveness(parts) : null,
    parts,
    rating: averageRating(workflow),
    rating_count: workflow.rating_count,
    decisions,
    approvals_approved: approvalsOf('APPROVED'),
    approvals_rejected: approvalsOf('REJECTED'),
    by_day: days(dayRows),
    failure_causes: causes,
    ratings,
  };
}

interface NodeRow {
  _id: string;
  executions: number;
  succeeded: number;
  failed: number;
  waiting: number;
  no_output: number;
  changes: number;
  tokens: number;
  average_ms: number | null;
  max_ms: number | null;
  last_at: Date | null;
  last_status: string;
  last_error: string;
}

/** How often each step ran and how it went: the figures on every card of the canvas. */
export async function nodeStats(workflowId: string) {
  const workflow = await findWorkflow(workflowId);
  const rows = await WorkflowStepModel.aggregate<NodeRow>([
    { $match: { workflow_id: workflow._id, parent_key: '' } },
    { $sort: { started_at: 1 } },
    {
      $group: {
        _id: '$node_id',
        executions: { $sum: 1 },
        succeeded: countIf({ $eq: ['$status', 'SUCCEEDED'] }),
        failed: countIf({ $in: ['$status', ['FAILED', 'INTERRUPTED']] }),
        waiting: countIf({ $eq: ['$status', 'WAITING'] }),
        no_output: countIf('$no_output'),
        changes: countIf('$changed'),
        tokens: { $sum: '$tokens' },
        average_ms: { $avg: { $cond: [{ $ne: ['$finished_at', null] }, '$duration_ms', null] } },
        max_ms: { $max: '$duration_ms' },
        last_at: { $last: '$started_at' },
        last_status: { $last: '$status' },
        last_error: { $last: '$error_message' },
      },
    },
  ]);
  return rows.map(({ _id, ...row }) => ({ node_id: _id, ...row, average_ms: row.average_ms === null ? null : Math.round(row.average_ms), success_rate: ratio(row.succeeded, row.succeeded + row.failed) }));
}

export async function nodeExecutions(workflowId: string, nodeId: string, limit: number | null | undefined): Promise<IWorkflowStep[]> {
  const workflow = await findWorkflow(workflowId);
  return WorkflowStepModel.find({ workflow_id: workflow._id, node_id: nodeId, parent_key: '' }).sort({ started_at: -1 }).limit(Math.min(Math.max(limit ?? 20, 1), 100)).select('-state');
}
