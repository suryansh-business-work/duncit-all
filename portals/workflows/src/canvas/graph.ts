import type { Edge, Node } from '@xyflow/react';
import { parseObject } from '../lib/format';
import type { FlowEdge, FlowNode, Issue, NodeKind, NodeStats, RunStep, StepStatus } from '../lib/types';

/** Between what the API stores and what React Flow draws. */

export type StepConfig = Record<string, unknown>;

/** What a step is doing in the run being shown. */
export interface LiveState {
  status: StepStatus | 'NOT_RUN';
  /** How often it ran here: a step of a loop runs once per item. */
  times: number;
  ms: number;
  noOutput: boolean;
  message: string;
}

export interface StepData extends Record<string, unknown> {
  kind: string;
  title: string;
  notes: string;
  config: StepConfig;
  exits: string[];
  issues: Issue[];
  stats: NodeStats | null;
  /** Null while editing. */
  live: LiveState | null;
}

export type CanvasNode = Node<StepData>;

export interface Option {
  key: string;
  label: string;
  when: string;
}

export function optionsOf(value: unknown): Option[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((row) => ({ key: String(row.key ?? ''), label: String(row.label ?? ''), when: String(row.when ?? '') }));
}

function baseExits(kind: string, config: StepConfig, meta: NodeKind | undefined): string[] {
  const keys = optionsOf(config.options)
    .map((option) => option.key)
    .filter(Boolean);
  if (kind === 'ai_decision') return keys;
  if (kind === 'switch') return [...keys, 'other'];
  if (kind === 'assert') return config.on_fail === 'stop' ? ['pass'] : ['pass', 'fail'];
  return [...(meta?.exits ?? ['next'])];
}

/** The exits a step has with these settings: the server's own rule (nodeKinds.exitsOf). */
export function exitsFor(kind: string, config: StepConfig, meta: NodeKind | undefined): string[] {
  const exits = baseExits(kind, config, meta);
  const takes = (name: string) => meta?.fields.some((field) => field.name === name) ?? false;
  if (config.on_empty === 'branch' && takes('on_empty')) exits.push('empty');
  if (config.on_error === 'branch' && takes('on_error')) exits.push('error');
  return exits;
}

export function defaultConfig(meta: NodeKind): StepConfig {
  return Object.fromEntries(meta.fields.filter((field) => field.default_json !== 'null').map((field) => [field.name, JSON.parse(field.default_json) as unknown]));
}

export function toCanvasNode(node: FlowNode): CanvasNode {
  return {
    id: node.id,
    type: 'step',
    position: { x: node.x, y: node.y },
    // A press on a card that cannot be dragged must not pan the canvas under it.
    className: 'nopan',
    data: { kind: node.kind, title: node.title, notes: node.notes, config: parseObject(node.config_json), exits: node.exits, issues: [], stats: null, live: null },
  };
}

export const toCanvasEdge = (edge: FlowEdge): Edge => ({ id: edge.id, source: edge.source, sourceHandle: edge.source_handle, target: edge.target });

/** A drawing as the API takes it. */
export function toGraphInput(nodes: readonly CanvasNode[], edges: readonly Edge[]) {
  return {
    nodes: nodes.map((node) => ({ id: node.id, kind: node.data.kind, title: node.data.title, notes: node.data.notes, config_json: JSON.stringify(node.data.config), x: Math.round(node.position.x), y: Math.round(node.position.y) })),
    edges: edges.map((edge) => ({ source: edge.source, source_handle: edge.sourceHandle ?? 'next', target: edge.target })),
  };
}

/** `send`, `send_2`, `send_3` … */
export function freeId(taken: readonly string[], wanted: string): string {
  if (!taken.includes(wanted)) return wanted;
  let index = 2;
  while (taken.includes(`${wanted}_${index}`)) index += 1;
  return `${wanted}_${index}`;
}

/** Trouble first, then what is still going, then what is done. */
const WEIGHT: Readonly<Record<StepStatus, number>> = { FAILED: 5, INTERRUPTED: 5, RUNNING: 4, WAITING: 3, SUCCEEDED: 2, SKIPPED: 1 };

/** What each step of a drawing is doing in a run, from its records. */
export function liveStates(steps: readonly RunStep[]): ReadonlyMap<string, LiveState> {
  const states = new Map<string, LiveState>();
  for (const step of steps) {
    if (step.parent_key) continue;
    const before = states.get(step.node_id);
    const worse = !before || WEIGHT[step.status] >= (before.status === 'NOT_RUN' ? 0 : WEIGHT[before.status]);
    states.set(step.node_id, {
      status: worse ? step.status : (before?.status ?? step.status),
      times: (before?.times ?? 0) + 1,
      ms: (before?.ms ?? 0) + step.duration_ms,
      noOutput: step.no_output,
      message: step.error_message || (before?.message ?? ''),
    });
  }
  return states;
}

/** The arrows a run went along: a finished step's exit, when the step it leads to ran too. */
export function takenEdges(edges: readonly Edge[], steps: readonly RunStep[]): ReadonlySet<string> {
  const exits = new Map<string, Set<string>>();
  for (const step of steps) if (step.exit) exits.set(step.node_id, (exits.get(step.node_id) ?? new Set()).add(step.exit));
  const ran = new Set(steps.map((step) => step.node_id));
  const taken = edges.filter((edge) => ran.has(edge.target) && (exits.get(edge.source)?.has(edge.sourceHandle ?? 'next') || (edge.sourceHandle === 'each' && ran.has(edge.source))));
  return new Set(taken.map((edge) => edge.id));
}
