import type { Edge, Node } from '@xyflow/react';
import { isNodeKind, type NodeKind } from './node-kinds';
import { onboardingExitsOf } from './onboarding';
import type { FlowEdgeDto, FlowNodeDto, NodeData } from './types';

/**
 * Between the API's graph (positions + JSON data) and React Flow's nodes and
 * edges. The canvas node's `data` wraps the step's own settings under `config`
 * so the card can also carry what is not persisted — its issues.
 */

export interface CanvasNodeData extends Record<string, unknown> {
  kind: NodeKind;
  config: NodeData;
  /** What the server said is wrong with this step, from the last save or test. */
  issues: string[];
}

export type CanvasNode = Node<CanvasNodeData, 'step'>;

const parse = (json: string): NodeData => {
  try {
    const value = JSON.parse(json);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
};

export function toCanvasNodes(nodes: readonly FlowNodeDto[]): CanvasNode[] {
  return nodes
    .filter((node) => isNodeKind(node.kind))
    .map((node) => ({
      id: node.id,
      type: 'step' as const,
      position: { x: node.x, y: node.y },
      deletable: node.kind !== 'trigger',
      data: { kind: node.kind as NodeKind, config: parse(node.data), issues: [] },
    }));
}

export function toCanvasEdges(edges: readonly FlowEdgeDto[]): Edge[] {
  return edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    sourceHandle: edge.source_handle,
    target: edge.target,
  }));
}

export interface NodeInput {
  id: string;
  kind: string;
  x: number;
  y: number;
  data: string;
}

export interface EdgeInput {
  id: string;
  source: string;
  source_handle: string;
  target: string;
}

export const toNodeInputs = (nodes: readonly CanvasNode[]): NodeInput[] =>
  nodes.map((node) => ({
    id: node.id,
    kind: node.data.kind,
    x: Math.round(node.position.x),
    y: Math.round(node.position.y),
    data: JSON.stringify(node.data.config),
  }));

export const toEdgeInputs = (edges: readonly Edge[]): EdgeInput[] =>
  edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    source_handle: edge.sourceHandle ?? 'next',
    target: edge.target,
  }));

/**
 * A saved graph sent back as it came — only the input fields, so the
 * `__typename` Apollo adds to every result never reaches an input type.
 */
export const savedGraphInputs = (nodes: readonly FlowNodeDto[], edges: readonly FlowEdgeDto[]) => ({
  nodes: nodes.map(({ id, kind, x, y, data }): NodeInput => ({ id, kind, x, y, data })),
  edges: edges.map(({ id, source, source_handle, target }): EdgeInput => ({ id, source, source_handle, target })),
});

/** A setting as text: a scalar as written; anything else (unset included) is blank, never "[object Object]". */
const textOf = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';

/** A keyword router's routes, each its comma-separated keywords — the mirror of the server's `routesOf`. */
export function routesOf(config: NodeData): string[] {
  const rows: unknown[] = Array.isArray(config.routes) ? config.routes : [];
  return rows.map((row) => textOf((row as { keywords?: unknown } | null)?.keywords).trim());
}

/** The exits a step offers — the mirror of the server's `exitsOf`. */
export function exitsOf(kind: NodeKind, config: NodeData): string[] {
  switch (kind) {
    case 'condition':
      return ['yes', 'no'];
    case 'wait_for_reply':
      return ['reply', 'timeout'];
    case 'ai_classify': {
      const labels = Array.isArray(config.labels) ? config.labels.filter(Boolean) : [];
      return [...labels.map((_label, index) => `label:${index}`), 'other'];
    }
    case 'keyword_router':
      return [...routesOf(config).map((_route, index) => `route:${index}`), 'other'];
    case 'handover':
      return [];
    case 'onboarding_action':
      return onboardingExitsOf(config);
    default:
      return ['next'];
  }
}

/** The label of a classify exit — the label text itself; other handles resolve through their keys. */
export function classifyLabelOf(config: NodeData, handle: string): string | null {
  if (!handle.startsWith('label:')) return null;
  const labels = Array.isArray(config.labels) ? config.labels : [];
  const index = Number(handle.slice('label:'.length));
  return String(labels[index] ?? '');
}

/** A router exit's position (0-based), or null for any other handle. */
export function routeIndexOf(handle: string): number | null {
  return handle.startsWith('route:') ? Number(handle.slice('route:'.length)) : null;
}

/**
 * The exit names after route `removed` is taken out of a router: that exit
 * leads nowhere (null) and every later route moves up one, so each arrow keeps
 * following the keywords it was drawn for rather than the position.
 */
export function routeRemovalMap(removed: number, count: number): Record<string, string | null> {
  const map: Record<string, string | null> = { [`route:${removed}`]: null };
  for (let index = removed + 1; index < count; index += 1) map[`route:${index}`] = `route:${index - 1}`;
  return map;
}

/** The arrows with one step's exits renamed, or dropped where the map says null; other arrows untouched. */
export function renameExits(edges: readonly Edge[], source: string, map: Readonly<Record<string, string | null>>): Edge[] {
  return edges.flatMap((edge) => {
    const handle = edge.sourceHandle ?? 'next';
    if (edge.source !== source || !Object.hasOwn(map, handle)) return [edge];
    const renamed = map[handle];
    return renamed === null ? [] : [{ ...edge, sourceHandle: renamed }];
  });
}

export const newId = (prefix: string): string =>
  `${prefix}_${Date.now().toString(36)}${globalThis.crypto.randomUUID().slice(0, 5)}`;

/** Where a step added from the palette lands: under the lowest step, in the trigger's column. */
export function nextPosition(nodes: readonly CanvasNode[]): { x: number; y: number } {
  if (!nodes.length) return { x: 80, y: 80 };
  const trigger = nodes.find((node) => node.data.kind === 'trigger') ?? nodes[0];
  const lowest = Math.max(...nodes.map((node) => node.position.y));
  return { x: trigger.position.x, y: lowest + 150 };
}
