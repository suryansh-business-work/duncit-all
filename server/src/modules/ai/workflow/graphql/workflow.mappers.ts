import { isRisky } from '../engine/approvalRules';
import type { WorkflowNode } from '../graph/graph.types';
import { trustedToolOf } from '../graph/actions';
import { defaultConfig, exitsOf, fieldsOf, type NodeKind } from '../graph/nodeKinds';
import type { IWorkflow, IWorkflowImprovement, IWorkflowRating, IWorkflowVersion } from '../models/workflow.model';
import type { IWorkflowApproval, IWorkflowDecision, IWorkflowLesson, IWorkflowSchedule } from '../models/workflowControl.model';
import type { IWorkflowRun, IWorkflowStep } from '../models/workflowRun.model';
import { rowFigures } from '../services/insights.service';
import type { UndoPlan } from '../services/revert.service';
import type { WorkflowSettings } from '../services/settings.service';
import type { WorkflowTemplate } from '../services/templates';
import { WORKFLOW_LIMITS } from '../workflow.constants';
import { categoriesOf } from '@microservices/mcp/catalog/self-service';
import { summaryOf } from '@microservices/mcp/tools/meta/shared';
import type { McpTool } from '@microservices/mcp/tools/tool.types';

/** Rows as the API answers them. */

export type Names = ReadonlyMap<string, string>;

const iso = (date: Date | null | undefined): string | null => (date ? new Date(date).toISOString() : null);
const isoOf = (date: Date): string => new Date(date).toISOString();
const name = (names: Names, id: string): string => names.get(id) ?? '';

/** A value as JSON, cut where a list would drown in it. */
export function cutJson(value: unknown, max: number = WORKFLOW_LIMITS.previewChars): { json: string; cut: boolean } {
  const json = JSON.stringify(value ?? null);
  return json.length > max ? { json: json.slice(0, max), cut: true } : { json, cut: false };
}

export const nodePub = (node: WorkflowNode) => ({
  id: node.id,
  kind: node.kind,
  title: node.title ?? '',
  notes: node.notes ?? '',
  config_json: JSON.stringify(node.config ?? {}),
  x: node.x ?? 0,
  y: node.y ?? 0,
  exits: exitsOf(node.kind, node.config ?? {}),
  tool: trustedToolOf({ kind: node.kind, config: node.config ?? {} }),
});

export const kindPub = (kind: NodeKind) => ({
  kind: kind.kind,
  group: kind.group,
  label: kind.label,
  description: kind.description,
  exits: exitsOf(kind.kind, defaultConfig(kind)),
  fields: fieldsOf(kind).map((field) => ({
    name: field.name,
    type: field.type,
    required: field.required ?? false,
    template: field.template ?? false,
    options: field.options ?? [],
    min: field.min ?? null,
    max: field.max ?? null,
    default_json: JSON.stringify(field.default ?? null),
    help: field.help,
  })),
});

export function workflowPub(workflow: IWorkflow, names: Names) {
  const doc = workflow.toObject() as IWorkflow;
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description,
    tags: doc.tags,
    status: doc.status,
    source: doc.source,
    version: doc.version,
    nodes: doc.nodes.map(nodePub),
    edges: doc.edges,
    inputs: doc.inputs,
    approval_mode: doc.approval_mode,
    concurrency: doc.concurrency,
    max_minutes: doc.max_minutes,
    notify_on_failure: doc.notify_on_failure,
    trusted_steps: doc.trusted_steps.map((step) => ({ node_id: step.node_id, tool: step.tool, by_name: name(names, step.by), at: isoOf(step.at) })),
    owner_id: doc.owner_id,
    owner_name: name(names, doc.owner_id),
    run_count: doc.run_count,
    last_run_at: iso(doc.last_run_at),
    last_status: doc.last_status,
    created_at: isoOf(doc.created_at),
    updated_at: isoOf(doc.updated_at),
    /** Read by the issues resolver. */
    doc: workflow,
  };
}

export const rowPub = (workflow: IWorkflow, names: Names, nextRuns: ReadonlyMap<string, Date>) => ({
  id: String(workflow._id),
  name: workflow.name,
  description: workflow.description,
  tags: workflow.tags,
  status: workflow.status,
  source: workflow.source,
  version: workflow.version,
  approval_mode: workflow.approval_mode,
  owner_name: name(names, workflow.owner_id),
  run_count: workflow.run_count,
  success_count: workflow.success_count,
  failure_count: workflow.failure_count,
  no_output_count: workflow.empty_count,
  ...rowFigures(workflow),
  rating_count: workflow.rating_count,
  last_run_at: iso(workflow.last_run_at),
  last_status: workflow.last_status,
  next_run_at: iso(nextRuns.get(String(workflow._id))),
  created_at: isoOf(workflow.created_at),
  updated_at: isoOf(workflow.updated_at),
});

export const versionPub = (version: IWorkflowVersion, names: Names) => ({
  id: String(version._id),
  version: version.version,
  note: version.note,
  node_count: version.nodes.length,
  created_by_name: name(names, version.created_by),
  created_at: isoOf(version.created_at),
});

/** The time worked so far: a run that is working has not added its current stretch yet. */
const workedMs = (run: IWorkflowRun): number => run.active_ms + (run.status === 'RUNNING' && run.working_since ? Math.max(0, Date.now() - run.working_since.getTime()) : 0);

export const runRowPub = (run: IWorkflowRun, names: Names) => ({
  id: String(run._id),
  workflow_id: String(run.workflow_id),
  workflow_name: run.workflow_name,
  version: run.version,
  status: run.status,
  mode: run.mode,
  trigger: run.trigger,
  started_by_name: name(names, run.started_by),
  message: run.message,
  error_message: run.error_message,
  no_output: run.no_output,
  wait_kind: run.wait_kind,
  resume_at: iso(run.resume_at),
  control: run.control,
  active_ms: Math.round(workedMs(run)),
  tokens_used: run.tokens,
  tool_calls: run.tool_calls,
  changes: run.changes,
  revert_status: run.revert_status,
  created_at: isoOf(run.created_at),
  started_at: iso(run.started_at),
  finished_at: iso(run.finished_at),
});

export function runPub(run: IWorkflowRun, names: Names) {
  const output = cutJson(run.output, 50_000);
  return {
    ...runRowPub(run, names),
    nodes: (run.graph?.nodes ?? []).map(nodePub),
    edges: run.graph?.edges ?? [],
    run_as_name: name(names, run.run_as),
    schedule_id: run.schedule_id,
    parent_run_id: run.parent_run_id,
    inputs_json: JSON.stringify(run.inputs ?? {}),
    output_json: output.json,
    output_cut: output.cut,
    error_code: run.error_code,
    error_node_id: run.error_node_id,
    reverted_by_name: name(names, run.reverted_by),
    reverted_at: iso(run.reverted_at),
  };
}

export function stepPub(step: IWorkflowStep, max?: number) {
  const input = cutJson(step.input, max);
  const output = cutJson(step.output, max);
  return {
    id: String(step._id),
    key: step.key,
    node_id: step.node_id,
    kind: step.kind,
    title: step.title,
    parent_key: step.parent_key,
    status: step.status,
    attempts: step.attempts,
    exit: step.exit,
    input_json: input.json,
    output_json: output.json,
    output_cut: output.cut || input.cut,
    no_output: step.no_output,
    error_code: step.error_code,
    error_message: step.error_message,
    tool: step.tool,
    risk: step.risk,
    reason: step.reason,
    changed: step.changed,
    simulated: step.simulated,
    tokens_used: step.tokens,
    approval_id: step.approval_id,
    decision_id: step.decision_id,
    child_run_id: step.child_run_id,
    revert: step.revert ? { status: step.revert.status, tool: step.revert.tool, message: step.revert.message, at: isoOf(step.revert.at) } : null,
    started_at: isoOf(step.started_at),
    finished_at: iso(step.finished_at),
    duration_ms: Math.round(step.duration_ms),
  };
}

export const undoPub = (plan: UndoPlan) => ({
  step_id: String(plan.step._id),
  title: plan.step.title || plan.step.tool,
  tool: plan.step.tool,
  possible: plan.tool !== null,
  undo_tool: plan.tool?.name ?? '',
  undo_args_json: JSON.stringify(plan.args),
  message: plan.message,
});

export interface WorkflowLabel {
  name: string;
  status: string;
}

export const schedulePub = (schedule: IWorkflowSchedule, names: Names, workflows: ReadonlyMap<string, WorkflowLabel>) => ({
  id: String(schedule._id),
  workflow_id: String(schedule.workflow_id),
  workflow_name: workflows.get(String(schedule.workflow_id))?.name ?? '',
  workflow_status: workflows.get(String(schedule.workflow_id))?.status ?? '',
  name: schedule.name,
  cron: schedule.cron,
  timezone: schedule.timezone,
  enabled: schedule.enabled,
  inputs_json: JSON.stringify(schedule.inputs ?? {}),
  starts_at: iso(schedule.starts_at),
  ends_at: iso(schedule.ends_at),
  max_runs: schedule.max_runs,
  run_count: schedule.run_count,
  next_run_at: iso(schedule.next_run_at),
  last_run_at: iso(schedule.last_run_at),
  last_run_id: schedule.last_run_id,
  last_note: schedule.last_note,
  created_by_name: name(names, schedule.created_by),
});

export const approvalPub = (approval: IWorkflowApproval, names: Names) => ({
  id: String(approval._id),
  run_id: String(approval.run_id),
  workflow_id: String(approval.workflow_id),
  workflow_name: approval.workflow_name,
  node_id: approval.node_id,
  kind: approval.kind,
  title: approval.title,
  message: approval.message,
  tool: approval.tool,
  risk: approval.risk,
  args_json: cutJson(approval.args, 50_000).json,
  options: approval.options.map(({ key, label }) => ({ key, label })),
  choice: approval.choice,
  status: approval.status,
  expires_at: isoOf(approval.expires_at),
  decided_by_name: name(names, approval.decided_by),
  decided_at: iso(approval.decided_at),
  note: approval.note,
  created_at: isoOf(approval.created_at),
});

export const decisionPub = (decision: IWorkflowDecision, names: Names) => ({
  id: String(decision._id),
  run_id: String(decision.run_id),
  workflow_id: String(decision.workflow_id),
  workflow_name: decision.workflow_name,
  node_id: decision.node_id,
  kind: decision.kind,
  question: decision.question,
  options: decision.options,
  choice: decision.choice,
  choice_label: decision.choice_label,
  reasoning: decision.reasoning,
  confidence: decision.confidence,
  made_by: decision.made_by,
  model: decision.ai_model,
  mode: decision.mode,
  verdict: decision.verdict,
  better_choice: decision.better_choice,
  lesson: decision.lesson,
  reviewed_by_name: name(names, decision.reviewed_by),
  reviewed_at: iso(decision.reviewed_at),
  created_at: isoOf(decision.created_at),
});

export const lessonPub = (lesson: IWorkflowLesson, names: Names, workflows: ReadonlyMap<string, WorkflowLabel>) => ({
  id: String(lesson._id),
  workflow_id: lesson.workflow_id,
  workflow_name: workflows.get(lesson.workflow_id)?.name ?? '',
  node_id: lesson.node_id,
  text: lesson.text,
  active: lesson.active,
  used_count: lesson.used_count,
  created_by_name: name(names, lesson.created_by),
  created_at: isoOf(lesson.created_at),
  updated_at: isoOf(lesson.updated_at),
});

export const ratingPub = (rating: IWorkflowRating, names: Names) => ({
  id: String(rating._id),
  run_id: rating.run_id,
  user_name: name(names, rating.user_id),
  stars: rating.stars,
  comment: rating.comment,
  created_at: isoOf(rating.created_at),
});

export const improvementPub = (row: IWorkflowImprovement) => ({ id: String(row._id), title: row.title, detail: row.detail, impact: row.impact, node_ids: row.node_ids, status: row.status, created_at: isoOf(row.created_at) });

export const templatePub = (template: WorkflowTemplate) => ({
  key: template.key,
  name: template.name,
  description: template.description,
  area: template.area,
  node_count: template.drawing.nodes.length,
  inputs: template.drawing.inputs,
});

export const settingsPub = (settings: WorkflowSettings, names: Names) => ({
  paused: settings.paused,
  paused_by_name: name(names, settings.paused_by),
  paused_at: iso(settings.paused_at),
  default_model: settings.default_model,
  allow_agents: settings.allow_agents,
  max_parallel_runs: settings.max_parallel_runs,
  max_runs_per_day: settings.max_runs_per_day,
  approval_hours: settings.approval_hours,
  retention_days: settings.retention_days,
  notify_approvals_email: settings.notify_approvals_email,
  always_ask_categories: settings.always_ask_categories,
  blocked_tools: settings.blocked_tools,
  updated_by_name: name(names, settings.updated_by),
  updated_at: iso(settings.updated_at),
});

export const toolPub = (tool: McpTool, settings: Pick<WorkflowSettings, 'always_ask_categories'>, withParameters: boolean) => ({
  name: tool.name,
  title: tool.title,
  category: tool.category,
  risk: tool.risk,
  summary: summaryOf(tool.description),
  risky: tool.risk !== 'READ' && isRisky(tool),
  always_asks: tool.risk !== 'READ' && categoriesOf(tool).some((category) => settings.always_ask_categories.includes(category)),
  parameters_json: withParameters ? JSON.stringify(tool.inputSchema) : null,
});
