import { z } from 'zod';
import { GraphQLError } from 'graphql';
import { issuesText } from '@utils/zod-issues';
import {
  CALL_WORKFLOW_ACTIONS,
  CALL_WORKFLOW_DATA_SOURCES,
  CALL_WORKFLOW_LIMITS as L,
  CALL_WORKFLOW_NODE_TYPES,
  type CallWorkflowNodeType,
} from './callWorkflow.constants';

/**
 * The saved shape of a call workflow: React Flow's own JSON
 * ({ nodes: [{ id, type, position, data }], edges: [{ id, source, target, data: { condition } }] }),
 * checked here so that the console, the Duncit CRM app and an MCP client all
 * get the same field-level errors. Fields React Flow adds for itself
 * (selected, width, …) are dropped, never stored.
 */

const text = (max: number) => z.string().trim().max(max).nullish();

const nodeData = z.object({
  label: text(L.label),
  /** The say line or goal, the ask question, the condition to check, or the end's closing line. */
  text: text(L.text),
  source: z.enum(CALL_WORKFLOW_DATA_SOURCES).nullish(),
  action: z.enum(CALL_WORKFLOW_ACTIONS).nullish(),
  stage: text(L.label),
  note: text(L.text),
  callback_in_hours: z.number().int().min(1).max(L.callback_max_days * 24).nullish(),
});

const nodeSchema = z.object({
  id: z.string().trim().min(1).max(L.node_id),
  type: z.enum(CALL_WORKFLOW_NODE_TYPES),
  position: z.object({ x: z.number(), y: z.number() }),
  data: nodeData.nullish(),
});

const edgeSchema = z.object({
  id: z.string().trim().min(1).max(L.node_id),
  source: z.string().trim().min(1).max(L.node_id),
  target: z.string().trim().min(1).max(L.node_id),
  data: z.object({ condition: text(L.condition) }).nullish(),
});

type RawNode = z.infer<typeof nodeSchema>;
type RawEdge = z.infer<typeof edgeSchema>;
type Issue = { path: (string | number)[]; message: string };

export interface CallWorkflowNodeData {
  label?: string;
  text?: string;
  source?: (typeof CALL_WORKFLOW_DATA_SOURCES)[number];
  action?: (typeof CALL_WORKFLOW_ACTIONS)[number];
  stage?: string;
  note?: string;
  callback_in_hours?: number;
}

export interface CallWorkflowNode {
  id: string;
  type: CallWorkflowNodeType;
  position: { x: number; y: number };
  data: CallWorkflowNodeData;
}

export interface CallWorkflowEdge {
  id: string;
  source: string;
  target: string;
  data: { condition?: string };
}

export interface CallWorkflowGraph {
  nodes: CallWorkflowNode[];
  edges: CallWorkflowEdge[];
}

/** What each node type must say to be usable by the AI. */
const REQUIRED: Partial<Record<CallWorkflowNodeType, { field: keyof CallWorkflowNodeData; message: string }>> = {
  say: { field: 'text', message: 'A say node needs the line or goal for the AI' },
  ask: { field: 'text', message: 'An ask node needs its question' },
  data: { field: 'source', message: 'A data node needs the source it reads' },
  condition: { field: 'text', message: 'A condition node needs what it checks' },
  action: { field: 'action', message: 'An action node needs the action it runs' },
};

function nodeIssues(node: RawNode, index: number): Issue[] {
  const rule = REQUIRED[node.type];
  const data = node.data ?? {};
  const issues: Issue[] = [];
  if (rule && !data[rule.field]) issues.push({ path: ['nodes', index, 'data', rule.field], message: rule.message });
  if (data.action === 'set_lead_stage' && !data.stage) {
    issues.push({ path: ['nodes', index, 'data', 'stage'], message: 'Pick the stage this action moves the lead to' });
  }
  return issues;
}

function duplicates(ids: string[], key: 'nodes' | 'edges'): Issue[] {
  const seen = new Set<string>();
  const issues: Issue[] = [];
  ids.forEach((id, index) => {
    if (seen.has(id)) issues.push({ path: [key, index, 'id'], message: `The id "${id}" is used twice` });
    seen.add(id);
  });
  return issues;
}

function edgeIssues(edge: RawEdge, index: number, types: Map<string, CallWorkflowNodeType>): Issue[] {
  const at = (field: string, message: string): Issue => ({ path: ['edges', index, field], message });
  if (!types.has(edge.source)) return [at('source', `No node has the id "${edge.source}"`)];
  if (!types.has(edge.target)) return [at('target', `No node has the id "${edge.target}"`)];
  if (edge.source === edge.target) return [at('target', 'An arrow cannot point back at its own node')];
  if (types.get(edge.target) === 'start') return [at('target', 'No arrow may lead into the start node')];
  if (types.get(edge.source) === 'end') return [at('source', 'An end node has no arrows out')];
  return [];
}

/** A node with several ways out must say when to take each one. */
function branchIssues(edges: RawEdge[]): Issue[] {
  const seen = new Set<string>();
  const branching = new Set<string>();
  for (const edge of edges) {
    if (seen.has(edge.source)) branching.add(edge.source);
    seen.add(edge.source);
  }
  const issues: Issue[] = [];
  edges.forEach((edge, index) => {
    if (branching.has(edge.source) && !edge.data?.condition) {
      issues.push({ path: ['edges', index, 'data', 'condition'], message: `Node "${edge.source}" has several branches: say when to take this one` });
    }
  });
  const pairs = new Set<string>();
  edges.forEach((edge, index) => {
    const pair = `${edge.source}>${edge.target}`;
    if (pairs.has(pair)) issues.push({ path: ['edges', index], message: `Two arrows go from "${edge.source}" to "${edge.target}"` });
    pairs.add(pair);
  });
  return issues;
}

/** Every node the start reaches by following arrows. */
export function reachableFrom(start: string, edges: readonly { source: string; target: string }[]): Set<string> {
  const seen = new Set<string>();
  const queue = [start];
  while (queue.length) {
    const id = queue.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const edge of edges) if (edge.source === id) queue.push(edge.target);
  }
  return seen;
}

function shapeIssues(nodes: RawNode[], edges: RawEdge[]): Issue[] {
  const starts = nodes.filter((node) => node.type === 'start');
  if (starts.length !== 1) return [{ path: ['nodes'], message: `A workflow needs exactly one start node (found ${starts.length})` }];
  const reached = reachableFrom(starts[0].id, edges);
  const issues: Issue[] = [];
  nodes.forEach((node, index) => {
    if (!reached.has(node.id)) issues.push({ path: ['nodes', index], message: `Node "${node.id}" cannot be reached from the start` });
  });
  return issues;
}

const graphSchema = z
  .object({
    nodes: z.array(nodeSchema).min(2, 'A workflow needs a start node and at least one more node').max(L.nodes),
    edges: z.array(edgeSchema).min(1, 'Connect the start node to the first step').max(L.edges),
  })
  .superRefine((graph, ctx) => {
    const types = new Map(graph.nodes.map((node) => [node.id, node.type]));
    const issues = [
      ...duplicates(graph.nodes.map((node) => node.id), 'nodes'),
      ...duplicates(graph.edges.map((edge) => edge.id), 'edges'),
      ...graph.nodes.flatMap(nodeIssues),
      ...graph.edges.flatMap((edge, index) => edgeIssues(edge, index, types)),
    ];
    // The shape is only worth checking once every node and arrow is sound.
    if (issues.length === 0) issues.push(...branchIssues(graph.edges), ...shapeIssues(graph.nodes, graph.edges));
    for (const issue of issues) ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
  });

/** A node's data without empty fields, so the stored graph holds only what was drawn. */
function cleanData(data: RawNode['data']): CallWorkflowNodeData {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data ?? {})) if (value !== null && value !== undefined && value !== '') out[key] = value;
  return out as CallWorkflowNodeData;
}

export const callWorkflowInputSchema = z.object({
  id: z.string().trim().nullish(),
  name: z.string().trim().min(1, 'Name is required').max(L.name),
  description: text(L.description),
  entry_conditions: z.string().trim().min(1, 'Say when the AI should pick this workflow').max(L.entry_conditions),
  is_active: z.boolean().nullish(),
  graph: graphSchema,
});

export type CallWorkflowInput = z.input<typeof callWorkflowInputSchema>;

/** Parse a save, or throw BAD_USER_INPUT naming every field that is wrong. */
export function parseCallWorkflow(input: unknown) {
  const result = callWorkflowInputSchema.safeParse(input);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }));
    throw new GraphQLError(issuesText(result.error), { extensions: { code: 'BAD_USER_INPUT', fields } });
  }
  const { graph, ...rest } = result.data;
  const clean: CallWorkflowGraph = {
    nodes: graph.nodes.map((node) => ({ id: node.id, type: node.type, position: node.position, data: cleanData(node.data) })),
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      data: edge.data?.condition ? { condition: edge.data.condition } : {},
    })),
  };
  return { ...rest, graph: clean };
}
