import { GraphQLError } from 'graphql';
import type { AuthUser } from '@context';
import type { WorkflowEdge, WorkflowNode } from '../graph/graph.types';
import { autoLayout } from '../graph/layout';
import { exitsOf, nodeKind } from '../graph/nodeKinds';
import type { IWorkflow } from '../models/workflow.model';
import { findWorkflow, parseConfig, saveDrawing, toEdges, toNode } from './definitions.service';

/**
 * One change to a drawing at a time, so an AI client builds and repairs a
 * workflow step by step instead of sending the whole of it back. Each is a
 * version, like a save in the console.
 */

const refuse = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

interface Parts {
  workflow: IWorkflow;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

async function open(id: string): Promise<Parts> {
  const workflow = await findWorkflow(id);
  const { nodes, edges } = workflow.toObject() as Pick<IWorkflow, 'nodes' | 'edges'>;
  return { workflow, nodes, edges };
}

function nodeOf(parts: Parts, nodeId: string): WorkflowNode {
  const node = parts.nodes.find((one) => one.id === nodeId);
  if (!node) throw refuse(`There is no step called ${nodeId}`);
  return node;
}

/** `send`, `send_2`, `send_3` … */
function freeId(nodes: readonly WorkflowNode[], wanted: string): string {
  const taken = new Set(nodes.map((node) => node.id));
  if (!taken.has(wanted)) return wanted;
  const index = Array.from({ length: nodes.length + 1 }, (_one, i) => i + 2).find((i) => !taken.has(`${wanted}_${i}`));
  return `${wanted}_${index}`;
}

export interface AddNodeInput {
  id?: string | null;
  kind: string;
  title?: string | null;
  notes?: string | null;
  config_json?: string | null;
  after_node_id?: string | null;
  after_exit?: string | null;
  x?: number | null;
  y?: number | null;
}

const COLUMN = 340;

export async function addNode(id: string, input: AddNodeInput, actor: AuthUser): Promise<IWorkflow> {
  const parts = await open(id);
  const previous = input.after_node_id ? nodeOf(parts, input.after_node_id) : null;
  const wanted = input.id?.trim() || input.kind;
  if (input.id && parts.nodes.some((node) => node.id === wanted)) throw refuse(`There is already a step called ${wanted}`);
  const placed = { x: input.x ?? (previous ? previous.x + COLUMN : 40 + parts.nodes.length * 40), y: input.y ?? previous?.y ?? 260 };
  const node = toNode({ ...input, id: freeId(parts.nodes, wanted), ...placed });
  const edges = [...parts.edges];
  if (previous) {
    const exit = input.after_exit || exitsOf(previous.kind, previous.config)[0] || 'next';
    assertExit(previous, exit);
    edges.push(...toEdges([{ source: previous.id, source_handle: exit, target: node.id }]));
  }
  return saveDrawing(parts.workflow, { nodes: [...parts.nodes, node], edges }, `Added ${node.title}`, actor);
}

export interface UpdateNodeInput {
  title?: string | null;
  notes?: string | null;
  config_json?: string | null;
  /** false keeps the settings that are not named. */
  replace_config?: boolean | null;
  x?: number | null;
  y?: number | null;
}

export async function updateNode(id: string, nodeId: string, input: UpdateNodeInput, actor: AuthUser): Promise<IWorkflow> {
  const parts = await open(id);
  const node = nodeOf(parts, nodeId);
  const given = parseConfig(input.config_json);
  const next: WorkflowNode = {
    ...node,
    title: input.title ?? node.title,
    notes: input.notes ?? node.notes,
    config: input.replace_config ? given : { ...node.config, ...given },
    x: input.x ?? node.x,
    y: input.y ?? node.y,
  };
  // An exit that is gone takes its arrows with it.
  const exits = exitsOf(next.kind, next.config);
  const edges = parts.edges.filter((edge) => edge.source !== nodeId || exits.includes(edge.source_handle));
  return saveDrawing(parts.workflow, { nodes: parts.nodes.map((one) => (one.id === nodeId ? next : one)), edges }, `Changed ${next.title}`, actor);
}

/** Takes a step out. With `bridge`, what led to it leads to what came after. */
export async function removeNode(id: string, nodeId: string, bridge: boolean, actor: AuthUser): Promise<IWorkflow> {
  const parts = await open(id);
  const node = nodeOf(parts, nodeId);
  if (node.kind === 'start') throw refuse('A workflow needs its Start');
  const into = parts.edges.filter((edge) => edge.target === nodeId);
  const out = parts.edges.filter((edge) => edge.source === nodeId);
  const bridges = bridge ? into.flatMap((from) => out.map((to) => ({ source: from.source, source_handle: from.source_handle, target: to.target }))) : [];
  const kept = parts.edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId);
  return saveDrawing(parts.workflow, { nodes: parts.nodes.filter((one) => one.id !== nodeId), edges: toEdges([...kept, ...bridges]) }, `Removed ${node.title}`, actor);
}

function assertExit(node: WorkflowNode, exit: string): void {
  const exits = exitsOf(node.kind, node.config);
  if (!exits.includes(exit)) throw refuse(`${node.title} does not leave by "${exit}". It leaves by: ${exits.join(', ') || 'nothing'}`);
}

export async function connectNodes(id: string, source: string, target: string, exit: string | null | undefined, actor: AuthUser): Promise<IWorkflow> {
  const parts = await open(id);
  const from = nodeOf(parts, source);
  nodeOf(parts, target);
  if (source === target) throw refuse('A step cannot lead to itself');
  const handle = exit || exitsOf(from.kind, from.config)[0] || 'next';
  assertExit(from, handle);
  return saveDrawing(parts.workflow, { nodes: parts.nodes, edges: toEdges([...parts.edges, { source, source_handle: handle, target }]) }, `Connected ${source} to ${target}`, actor);
}

export async function disconnectNodes(id: string, source: string, target: string, exit: string | null | undefined, actor: AuthUser): Promise<IWorkflow> {
  const parts = await open(id);
  const edges = parts.edges.filter((edge) => !(edge.source === source && edge.target === target && (!exit || edge.source_handle === exit)));
  if (edges.length === parts.edges.length) throw refuse('There is no such arrow');
  return saveDrawing(parts.workflow, { nodes: parts.nodes, edges }, `Disconnected ${source} from ${target}`, actor);
}

export async function tidyWorkflow(id: string, actor: AuthUser): Promise<IWorkflow> {
  const parts = await open(id);
  return saveDrawing(parts.workflow, { nodes: autoLayout({ nodes: parts.nodes, edges: parts.edges }), edges: parts.edges }, 'Tidied', actor);
}

/** The label a kind goes by. */
export const kindLabel = (kind: string): string => nodeKind(kind)?.label ?? kind;
