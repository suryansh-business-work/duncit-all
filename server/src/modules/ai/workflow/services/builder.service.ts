import { GraphQLError } from 'graphql';
import type { AuthUser } from '@context';
import { rankTools } from '@modules/ai/askDuncit/mcp/askDuncit.search';
import { toolSheet } from '@modules/ai/askDuncit/mcp/askDuncit.toolSheet';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { asRecord, askAi, parseJson, type AiAsk } from '../engine/ai';
import { lookupsFor, toolBoxFor, type ToolBox } from '../engine/tools';
import type { WorkflowIssue } from '../graph/graph.types';
import { exitsOf, fieldsOf, defaultConfig, NODE_KINDS } from '../graph/nodeKinds';
import { hasErrors, validateGraph } from '../graph/validate';
import { asText, PIPE_NAMES } from '../graph/values';
import { WorkflowImprovementModel, type IWorkflow, type IWorkflowImprovement } from '../models/workflow.model';
import { WorkflowDecisionModel } from '../models/workflowControl.model';
import { WorkflowRunModel } from '../models/workflowRun.model';
import { WORKFLOW_LIMITS, WorkflowStepError } from '../workflow.constants';
import { createWorkflow, findWorkflow, graphInput, saveDrawing, toEdges, toInputs, toNode, type Drawing } from './definitions.service';
import { nodeStats, workflowInsights } from './insights.service';
import { getWorkflowSettings, parseInput } from './settings.service';

/**
 * AI that builds and improves workflows. It only ever draws: what it makes is a
 * draft, checked like any other, and nothing runs until a person says so.
 */

const MAX_TOOLS = 45;
const REFERENCES = `They are written {{input.key}}, {{steps.node_id.path}}, {{vars.name}}, and inside a loop {{item.path}} and {{index}}; {{now}} and {{today}} are the time. A value that is exactly one reference keeps its type. Pipes: ${PIPE_NAMES.join(', ')}, as in {{steps.find.items | count}}.`;

/** The step kinds as the model reads them. */
export function kindsSheet(): string {
  return NODE_KINDS.map((kind) => {
    const fields = fieldsOf(kind).map((field) => `${field.name}${field.required ? '*' : ''}: ${field.options ? field.options.join('|') : field.type} (${field.help})`);
    return `- ${kind.kind}: ${kind.description} Exits: ${exitsOf(kind.kind, defaultConfig(kind)).join(', ') || 'none'}. Settings: ${fields.join('; ') || 'none'}`;
  }).join('\n');
}

function toolsSheet(box: ToolBox, request: string): string {
  return rankTools(box.usable, request, MAX_TOOLS)
    .map(({ tool }) => toolSheet(tool, false))
    .join('\n');
}

interface Built {
  name: string;
  description: string;
  drawing: Drawing;
  issues: WorkflowIssue[];
}

function readDrawing(answer: unknown): Omit<Built, 'issues'> {
  const record = asRecord(answer);
  const steps = Array.isArray(record.nodes) ? record.nodes.map(asRecord) : [];
  const parsed = parseInput(graphInput, {
    nodes: steps.map((step) => ({ id: step.id, kind: step.kind, title: step.title, notes: step.notes, config_json: JSON.stringify(step.config ?? {}) })),
    edges: record.edges ?? [],
    inputs: record.inputs ?? [],
  });
  return {
    name: asText(record.name).slice(0, WORKFLOW_LIMITS.nameMax),
    description: asText(record.description).slice(0, WORKFLOW_LIMITS.descriptionMax),
    drawing: { nodes: parsed.nodes.map(toNode), edges: toEdges(parsed.edges), inputs: toInputs(parsed.inputs ?? []) },
  };
}

async function check(built: Omit<Built, 'issues'>, actor: AuthUser, workflowId?: string): Promise<Built> {
  return { ...built, issues: validateGraph(built.drawing, built.drawing.inputs ?? [], await lookupsFor(actor, workflowId)) };
}

const asGraphQL = (error: unknown): never => {
  if (error instanceof WorkflowStepError) throw new GraphQLError(error.message, { extensions: { code: error.code } });
  throw error;
};

interface DrawRequest {
  request: string;
  actor: AuthUser;
  workflowId?: string;
  current?: Drawing;
}

/** One drawing, and one chance to repair what the check found. */
async function draw({ request, actor, workflowId, current }: DrawRequest): Promise<Built> {
  const box = await toolBoxFor(actor);
  const prompt = await resolvePrompt('workflow.build', { kinds: kindsSheet(), tools: toolsSheet(box, request), references: REFERENCES });
  const ctx = { user: actor, settings: box.settings, workflow: { _id: workflowId ?? 'new' } } as unknown as Parameters<typeof askAi>[0];
  const ask = (user: string): Omit<AiAsk, never> => ({ task: 'workflow.build', system: prompt.content, user, json: true, model: prompt.model, maxTokens: 8000 });
  const before = current ? `\n\nThe workflow as it is:\n${JSON.stringify(current)}` : '';
  try {
    const first = await askAi(ctx, ask(`${request}${before}`));
    const built = await check(readDrawing(parseJson(first.content)), actor, workflowId);
    if (!hasErrors(built.issues)) return built;
    const problems = built.issues.filter((issue) => issue.level === 'ERROR').map((issue) => `- ${issue.node_id}: ${issue.message}`);
    const second = await askAi(ctx, ask(`${request}${before}\n\nYour last answer:\n${first.content}\n\nIt has these problems. Answer again with the whole workflow, repaired:\n${problems.join('\n')}`));
    return await check(readDrawing(parseJson(second.content)), actor, workflowId);
  } catch (error) {
    return asGraphQL(error);
  }
}

const requestText = (raw: string): string => {
  const text = raw.trim();
  if (text.length < 10) throw new GraphQLError('Say what the workflow should do in at least 10 characters', { extensions: { code: 'BAD_USER_INPUT' } });
  return text.slice(0, 6000);
};

/** A new draft from a description in words. */
export async function generateWorkflow(request: string, actor: AuthUser): Promise<IWorkflow> {
  const text = requestText(request);
  const built = await draw({ request: text, actor });
  return createWorkflow({ name: built.name || text.slice(0, WORKFLOW_LIMITS.nameMax), description: built.description }, actor, { source: 'AI', drawing: built.drawing, overMcp: false });
}

/** Changes a workflow as asked, as its next version. The one before can be brought back. */
export async function reviseWorkflow(id: string, request: string, actor: AuthUser): Promise<IWorkflow> {
  const workflow = await findWorkflow(id);
  const text = requestText(request);
  const { nodes, edges, inputs } = workflow.toObject() as unknown as Drawing;
  const built = await draw({ request: `Change this workflow: ${text}`, actor, workflowId: id, current: { nodes, edges, inputs } });
  const placed = new Map(nodes.map((node) => [node.id, node]));
  // What was already on the canvas stays where it was.
  const kept = built.drawing.nodes.map((node) => ({ ...node, x: placed.get(node.id)?.x ?? node.x, y: placed.get(node.id)?.y ?? node.y }));
  return saveDrawing(workflow, { ...built.drawing, nodes: kept }, `AI: ${text}`.slice(0, 300), actor);
}

async function evidence(workflow: IWorkflow): Promise<string> {
  const id = String(workflow._id);
  const [insights, steps, failures, wrong] = await Promise.all([
    workflowInsights(id, 90),
    nodeStats(id),
    WorkflowRunModel.find({ workflow_id: workflow._id, status: 'FAILED' }).sort({ created_at: -1 }).limit(10).select('error_code error_message error_node_id created_at').lean(),
    WorkflowDecisionModel.find({ workflow_id: workflow._id, verdict: 'WRONG' }).sort({ created_at: -1 }).limit(10).select('question choice_label better_choice lesson').lean(),
  ]);
  const ratings = insights.ratings.map(({ stars, comment }) => ({ stars, comment }));
  const { nodes, edges } = workflow.toObject() as unknown as Drawing;
  return JSON.stringify({ name: workflow.name, description: workflow.description, nodes, edges, score: insights.score, totals: insights.totals, parts: insights.parts, steps, failures, wrong_decisions: wrong, ratings });
}

const IMPACTS = ['HIGH', 'MEDIUM', 'LOW'];

/** Suggestions from how it really ran. They change nothing by themselves. */
export async function improveWorkflow(id: string, actor: AuthUser): Promise<IWorkflowImprovement[]> {
  const workflow = await findWorkflow(id);
  if (workflow.run_count === 0) throw new GraphQLError('Run it at least once first: suggestions are made from how it ran', { extensions: { code: 'BAD_USER_INPUT' } });
  const prompt = await resolvePrompt('workflow.improve', { kinds: kindsSheet() });
  const ctx = { user: actor, settings: await getWorkflowSettings(), workflow } as unknown as Parameters<typeof askAi>[0];
  try {
    const answer = await askAi(ctx, { task: 'workflow.improve', system: prompt.content, user: await evidence(workflow), json: true, model: prompt.model, maxTokens: 3000 });
    const record = asRecord(parseJson(answer.content));
    const rows = (Array.isArray(record.suggestions) ? record.suggestions : []).map(asRecord).filter((row) => asText(row.title)).slice(0, 8);
    return await WorkflowImprovementModel.create(
      rows.map((row) => ({
        workflow_id: workflow._id,
        title: asText(row.title).slice(0, 160),
        detail: asText(row.detail).slice(0, 2000),
        impact: IMPACTS.includes(asText(row.impact).toUpperCase()) ? asText(row.impact).toUpperCase() : 'MEDIUM',
        node_ids: Array.isArray(row.node_ids) ? row.node_ids.map(asText) : [],
      }))
    );
  } catch (error) {
    return asGraphQL(error);
  }
}
