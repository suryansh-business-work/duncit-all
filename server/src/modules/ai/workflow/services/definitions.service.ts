import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { lookupsFor } from '../engine/tools';
import { INPUT_TYPES, type WorkflowEdge, type WorkflowInput, type WorkflowIssue, type WorkflowNode } from '../graph/graph.types';
import { spendingOf, trustedToolOf } from '../graph/actions';
import { autoLayout, isUnplaced } from '../graph/layout';
import { defaultConfig, nodeKind } from '../graph/nodeKinds';
import { hasErrors, validateGraph } from '../graph/validate';
import { WorkflowModel, WorkflowVersionModel, type IWorkflow, type IWorkflowVersion } from '../models/workflow.model';
import { WorkflowScheduleModel } from '../models/workflowControl.model';
import { APPROVAL_MODES, CONCURRENCY_MODES, WORKFLOW_LIMITS, WORKFLOW_STATUSES, type WorkflowSource, type WorkflowStatus } from '../workflow.constants';
import { parseInput } from './settings.service';

/** Workflows themselves: create, draw, switch on, copy, bring back and remove. */

const refuse = (message: string, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });

export async function findWorkflow(id: string): Promise<IWorkflow> {
  const workflow = Types.ObjectId.isValid(id) ? await WorkflowModel.findOne({ _id: id, deleted_at: null }) : null;
  if (!workflow) throw refuse('This workflow is not there any more', 'NOT_FOUND');
  return workflow;
}

/** The drawing alone, as plain values. */
function plain(workflow: IWorkflow): Required<Drawing> {
  const { nodes, edges, inputs } = workflow.toObject() as Required<Drawing>;
  return { nodes, edges, inputs };
}

/** What is wrong with it, for whoever it runs as. */
export async function issuesOf(workflow: IWorkflow, user: AuthUser): Promise<WorkflowIssue[]> {
  const { nodes, edges, inputs } = plain(workflow);
  return validateGraph({ nodes, edges }, inputs, await lookupsFor(user, String(workflow._id)));
}

const nodeInput = z.object({
  id: z.string().trim().min(1).max(40),
  kind: z.string().trim().min(1).max(40),
  title: z.string().trim().max(120).nullish(),
  notes: z.string().max(2000).nullish(),
  config_json: z.string().max(100_000).nullish(),
  x: z.number().nullish(),
  y: z.number().nullish(),
});
const edgeInput = z.object({ id: z.string().trim().max(80).nullish(), source: z.string().trim().min(1), source_handle: z.string().trim().nullish(), target: z.string().trim().min(1) });
const inputInput = z.object({
  key: z.string().trim().regex(/^[A-Za-z_]\w{0,39}$/, 'An input key may hold only letters, numbers and _'),
  label: z.string().trim().max(80).nullish(),
  type: z.enum(INPUT_TYPES).nullish(),
  required: z.boolean().nullish(),
  default_value: z.string().max(4000).nullish(),
  help: z.string().trim().max(300).nullish(),
  options: z.array(z.string().trim().max(120)).max(50).nullish(),
});

export const graphInput = z.object({
  nodes: z.array(nodeInput).max(WORKFLOW_LIMITS.maxNodes, `A workflow can hold ${WORKFLOW_LIMITS.maxNodes} steps at most`),
  edges: z.array(edgeInput).max(WORKFLOW_LIMITS.maxEdges),
  inputs: z.array(inputInput).max(WORKFLOW_LIMITS.maxInputs, `A workflow can ask for ${WORKFLOW_LIMITS.maxInputs} inputs at most`).nullish(),
  note: z.string().trim().max(300).nullish(),
});

const detailsInput = z.object({
  name: z.string().trim().min(2, 'Give it a name of at least 2 characters').max(WORKFLOW_LIMITS.nameMax, `The name can be ${WORKFLOW_LIMITS.nameMax} characters at most`),
  description: z.string().trim().max(WORKFLOW_LIMITS.descriptionMax, `The description can be ${WORKFLOW_LIMITS.descriptionMax} characters at most`).nullish(),
  tags: z.array(z.string().trim().min(1).max(30)).max(WORKFLOW_LIMITS.maxTags).nullish(),
  approval_mode: z.enum(APPROVAL_MODES).nullish(),
  concurrency: z.enum(CONCURRENCY_MODES).nullish(),
  max_minutes: z.number().int().min(1).max(WORKFLOW_LIMITS.maxRunMinutes).nullish(),
  notify_on_failure: z.boolean().nullish(),
});

export function parseConfig(raw: string | null | undefined): Record<string, unknown> {
  if (!raw?.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // Said below, the same as any other wrong shape.
  }
  throw refuse('The settings of a step must be a JSON object');
}

/** A step as it is stored: its own settings over the defaults of its kind. */
export function toNode(raw: z.infer<typeof nodeInput>): WorkflowNode {
  const kind = nodeKind(raw.kind);
  if (!kind) throw refuse(`There is no step kind called ${raw.kind}`);
  return { id: raw.id, kind: raw.kind, title: raw.title || kind.label, notes: raw.notes ?? '', config: { ...defaultConfig(kind), ...parseConfig(raw.config_json) }, x: raw.x ?? 0, y: raw.y ?? 0 };
}

const edgeId = (edge: { source: string; source_handle?: string | null; target: string }) => `${edge.source}:${edge.source_handle || 'next'}:${edge.target}`;

export function toEdges(raw: ReadonlyArray<z.infer<typeof edgeInput>>): WorkflowEdge[] {
  const byId = new Map(raw.map((edge) => [edgeId(edge), { id: edgeId(edge), source: edge.source, source_handle: edge.source_handle || 'next', target: edge.target }]));
  return [...byId.values()];
}

export function toInputs(raw: ReadonlyArray<z.infer<typeof inputInput>>): WorkflowInput[] {
  return raw.map((input) => ({
    key: input.key,
    label: input.label || input.key,
    type: input.type ?? 'TEXT',
    required: input.required ?? false,
    default_value: input.default_value ?? '',
    help: input.help ?? '',
    options: input.options ?? [],
  }));
}

async function keepVersion(workflow: IWorkflow, note: string, actor: AuthUser): Promise<void> {
  await WorkflowVersionModel.create({ workflow_id: workflow._id, version: workflow.version, ...plain(workflow), note, created_by: actor.id });
  const oldest = workflow.version - WORKFLOW_LIMITS.maxVersions;
  if (oldest > 0) await WorkflowVersionModel.deleteMany({ workflow_id: workflow._id, version: { $lte: oldest } });
}

/** Trust is for one step with one tool: it goes when either does. */
function dropStaleTrust(workflow: IWorkflow): void {
  const { nodes } = plain(workflow);
  const toolOf = (nodeId: string) => trustedToolOf(nodes.find((one) => one.id === nodeId));
  workflow.trusted_steps = workflow.trusted_steps.filter((step) => toolOf(step.node_id) === step.tool);
}

/** A person trusted the budget they saw. Another one, whoever drew it, asks again before money is spent. */
function dropSpendingTrust(workflow: IWorkflow, before: string): void {
  if (spendingOf(plain(workflow).nodes) === before) return;
  if (workflow.approval_mode === 'TRUSTED') workflow.approval_mode = 'RISKY';
  workflow.trusted_steps = workflow.trusted_steps.filter((step) => step.tool !== 'marketing_start_social_boost');
}

export interface Drawing {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  inputs?: WorkflowInput[];
}

/** Saves a drawing as the next version. An active workflow that would no longer run is paused, never left to fail. */
export async function saveDrawing(workflow: IWorkflow, drawing: Drawing, note: string, actor: AuthUser): Promise<IWorkflow> {
  const spending = spendingOf(plain(workflow).nodes);
  workflow.set('nodes', isUnplaced(drawing.nodes) ? autoLayout(drawing) : drawing.nodes);
  workflow.set('edges', drawing.edges);
  if (drawing.inputs) workflow.set('inputs', drawing.inputs);
  workflow.version += 1;
  workflow.updated_by = actor.id;
  dropStaleTrust(workflow);
  dropSpendingTrust(workflow, spending);
  workflow.markModified('nodes');
  if (workflow.status === 'ACTIVE' && hasErrors(await issuesOf(workflow, actor))) workflow.status = 'PAUSED';
  await workflow.save();
  await keepVersion(workflow, note, actor);
  return workflow;
}

const START: WorkflowNode = { id: 'start', kind: 'start', title: 'Start', notes: '', config: {}, x: 40, y: 40 };

export interface CreateOptions {
  source: WorkflowSource;
  drawing?: Drawing;
  /** Over MCP nobody trusts anything in advance. */
  overMcp: boolean;
}

export async function createWorkflow(raw: unknown, actor: AuthUser, options: CreateOptions): Promise<IWorkflow> {
  const input = parseInput(detailsInput, raw);
  assertTrust(input.approval_mode, options.overMcp);
  const drawing = options.drawing ?? { nodes: [START], edges: [], inputs: [] };
  const workflow = new WorkflowModel({
    name: input.name,
    description: input.description ?? '',
    tags: input.tags ?? [],
    approval_mode: input.approval_mode ?? 'RISKY',
    concurrency: input.concurrency ?? 'SKIP',
    max_minutes: input.max_minutes ?? 30,
    notify_on_failure: input.notify_on_failure ?? true,
    source: options.source,
    nodes: isUnplaced(drawing.nodes) ? autoLayout(drawing) : drawing.nodes,
    edges: drawing.edges,
    inputs: drawing.inputs ?? [],
    owner_id: actor.id,
    created_by: actor.id,
    updated_by: actor.id,
  });
  await workflow.save();
  await keepVersion(workflow, 'Created', actor);
  return workflow;
}

function assertTrust(mode: string | null | undefined, overMcp: boolean): void {
  if (overMcp && mode === 'TRUSTED') throw refuse('Only a person in the Workflows console can let a workflow run without asking');
}

export async function updateWorkflow(id: string, raw: unknown, actor: AuthUser, overMcp: boolean): Promise<IWorkflow> {
  const workflow = await findWorkflow(id);
  const input = parseInput(detailsInput, raw);
  assertTrust(input.approval_mode, overMcp);
  const given = Object.entries(input).filter(([, value]) => value !== null && value !== undefined);
  Object.assign(workflow, Object.fromEntries(given), { updated_by: actor.id });
  return workflow.save();
}

export async function saveGraph(id: string, raw: unknown, actor: AuthUser, expectedVersion?: number | null): Promise<IWorkflow> {
  const workflow = await findWorkflow(id);
  if (expectedVersion && expectedVersion !== workflow.version) throw refuse('Somebody else changed this workflow. Open it again before saving', 'CONFLICT');
  const input = parseInput(graphInput, raw);
  return saveDrawing(workflow, { nodes: input.nodes.map(toNode), edges: toEdges(input.edges), inputs: input.inputs ? toInputs(input.inputs) : undefined }, input.note ?? '', actor);
}

export async function setStatus(id: string, status: WorkflowStatus, actor: AuthUser): Promise<IWorkflow> {
  const workflow = await findWorkflow(id);
  if (!WORKFLOW_STATUSES.includes(status)) throw refuse('Unknown status');
  if (status === 'ACTIVE') {
    const error = (await issuesOf(workflow, actor)).find((issue) => issue.level === 'ERROR');
    if (error) throw refuse(`Fix the workflow first: ${error.message}`, 'INVALID_WORKFLOW');
  }
  workflow.status = status;
  workflow.updated_by = actor.id;
  return workflow.save();
}

export async function duplicateWorkflow(id: string, name: string | null | undefined, actor: AuthUser): Promise<IWorkflow> {
  const workflow = await findWorkflow(id);
  const { nodes, edges, inputs } = plain(workflow);
  const title = (name?.trim() || `${workflow.name} (copy)`).slice(0, WORKFLOW_LIMITS.nameMax);
  // A copy starts untrusted and off, whoever makes it.
  return createWorkflow({ name: title, description: workflow.description, tags: [...workflow.tags], approval_mode: 'RISKY', concurrency: workflow.concurrency, max_minutes: workflow.max_minutes }, actor, { source: 'COPY', drawing: { nodes, edges, inputs }, overMcp: false });
}

export async function deleteWorkflow(id: string, actor: AuthUser): Promise<boolean> {
  const workflow = await findWorkflow(id);
  workflow.deleted_at = new Date();
  workflow.status = 'ARCHIVED';
  workflow.updated_by = actor.id;
  await workflow.save();
  await WorkflowScheduleModel.updateMany({ workflow_id: workflow._id }, { $set: { enabled: false, next_run_at: null } });
  return true;
}

/** A person's word that one step may change data without asking. */
export async function trustStep(id: string, nodeId: string, trusted: boolean, actor: AuthUser): Promise<IWorkflow> {
  const workflow = await findWorkflow(id);
  const node = plain(workflow).nodes.find((one) => one.id === nodeId);
  const tool = trustedToolOf(node);
  if (!node || !tool) throw refuse('Only a step that runs a Duncit tool or a web request can be trusted');
  workflow.trusted_steps = workflow.trusted_steps.filter((step) => step.node_id !== nodeId);
  if (trusted) workflow.trusted_steps.push({ node_id: nodeId, tool, by: actor.id, at: new Date() });
  workflow.updated_by = actor.id;
  return workflow.save();
}

export async function versionsOf(id: string): Promise<IWorkflowVersion[]> {
  const workflow = await findWorkflow(id);
  return WorkflowVersionModel.find({ workflow_id: workflow._id }).sort({ version: -1 }).limit(WORKFLOW_LIMITS.maxVersions);
}

export async function restoreVersion(id: string, version: number, actor: AuthUser): Promise<IWorkflow> {
  const workflow = await findWorkflow(id);
  const found = await WorkflowVersionModel.findOne({ workflow_id: workflow._id, version });
  if (!found) throw refuse('This version is not there any more', 'NOT_FOUND');
  const { nodes, edges, inputs } = found.toObject() as Drawing & { inputs: WorkflowInput[] };
  return saveDrawing(workflow, { nodes, edges, inputs }, `Brought back version ${version}`, actor);
}

const TABLE: TableEntityConfig = {
  searchFields: ['name', 'description', 'tags'],
  sortFields: { name: 'name', status: 'status', run_count: 'run_count', success_count: 'success_count', last_run_at: 'last_run_at', updated_at: 'updated_at', created_at: 'created_at' },
  filterFields: {
    name: { path: 'name', type: 'string' },
    status: { path: 'status', type: 'enum' },
    source: { path: 'source', type: 'enum' },
    approval_mode: { path: 'approval_mode', type: 'enum' },
    last_status: { path: 'last_status', type: 'enum' },
    tags: { path: 'tags', type: 'string' },
    run_count: { path: 'run_count', type: 'number' },
    last_run_at: { path: 'last_run_at', type: 'date' },
    updated_at: { path: 'updated_at', type: 'date' },
  },
  defaultSort: { updated_at: -1 },
};

export const workflowsTable = (query: TableQueryInput | null | undefined) =>
  runTableQuery<IWorkflow>(WorkflowModel, { deleted_at: null }, query, TABLE, { projection: { nodes: 0, edges: 0 } });
