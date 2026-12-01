import type { WorkflowEdge, WorkflowGraph, WorkflowNode } from './graph.types';

/**
 * The shape of a workflow: which steps a loop owns, which level a step belongs
 * to, and whether the arrows go round in a circle. A loop's body is every step
 * reachable from its `each` exit; it runs on its own level, once per item.
 */

export const EACH = 'each';
/** The level every step outside a loop belongs to. */
export const MAIN_SCOPE = '';

export interface Topology {
  byId: ReadonlyMap<string, WorkflowNode>;
  outgoing: ReadonlyMap<string, WorkflowEdge[]>;
  incoming: ReadonlyMap<string, WorkflowEdge[]>;
  /** Each step's innermost loop, or MAIN_SCOPE. */
  scopeOf: ReadonlyMap<string, string>;
  /** Steps on a circle; a workflow with any cannot run. */
  cyclic: ReadonlySet<string>;
  /** Steps two loops, or a loop and the outside, both claim. */
  tangled: ReadonlySet<string>;
}

function groupBy(edges: readonly WorkflowEdge[], key: (edge: WorkflowEdge) => string): Map<string, WorkflowEdge[]> {
  const out = new Map<string, WorkflowEdge[]>();
  for (const edge of edges) out.set(key(edge), [...(out.get(key(edge)) ?? []), edge]);
  return out;
}

/** Every step reachable by following arrows from these. */
export function reachable(from: readonly string[], outgoing: ReadonlyMap<string, WorkflowEdge[]>): Set<string> {
  const seen = new Set<string>();
  const queue = [...from];
  while (queue.length) {
    const id = queue.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const edge of outgoing.get(id) ?? []) queue.push(edge.target);
  }
  return seen;
}

/** Kahn's algorithm: whatever is left when no step has zero arrows in is on a circle, or behind one. */
function findCycles(nodes: readonly WorkflowNode[], edges: readonly WorkflowEdge[]): Set<string> {
  const degree = new Map(nodes.map((node) => [node.id, 0]));
  for (const edge of edges) degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1);
  const queue = [...degree].filter(([, count]) => count === 0).map(([id]) => id);
  const outgoing = groupBy(edges, (edge) => edge.source);
  const left = new Set(degree.keys());
  while (queue.length) {
    const id = queue.pop() as string;
    left.delete(id);
    for (const edge of outgoing.get(id) ?? []) {
      const next = (degree.get(edge.target) ?? 0) - 1;
      degree.set(edge.target, next);
      if (next === 0) queue.push(edge.target);
    }
  }
  return left;
}

function bodyOf(loop: WorkflowNode, outgoing: ReadonlyMap<string, WorkflowEdge[]>): Set<string> {
  const entries = (outgoing.get(loop.id) ?? []).filter((edge) => edge.source_handle === EACH).map((edge) => edge.target);
  return reachable(entries, outgoing);
}

export function topologyOf(graph: WorkflowGraph): Topology {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const edges = graph.edges.filter((edge) => byId.has(edge.source) && byId.has(edge.target));
  const outgoing = groupBy(edges, (edge) => edge.source);
  const incoming = groupBy(edges, (edge) => edge.target);
  const cyclic = findCycles(graph.nodes, edges);
  const bodies = graph.nodes
    .filter((node) => node.kind === 'loop' && !cyclic.has(node.id))
    .map((loop) => ({ id: loop.id, body: bodyOf(loop, outgoing) }))
    // The smallest body that holds a step is its innermost loop.
    .sort((a, b) => a.body.size - b.body.size);
  const scopeOf = new Map<string, string>();
  for (const node of graph.nodes) scopeOf.set(node.id, bodies.find(({ body }) => body.has(node.id))?.id ?? MAIN_SCOPE);

  const tangled = new Set<string>();
  for (const edge of edges) {
    const entersLoop = edge.source_handle === EACH && byId.get(edge.source)?.kind === 'loop';
    const expected = entersLoop ? edge.source : scopeOf.get(edge.source);
    if (scopeOf.get(edge.target) !== expected) tangled.add(edge.target);
  }
  return { byId, outgoing, incoming, scopeOf, cyclic, tangled };
}

/** The steps of one level and the arrows between them, in drawing order. */
export function levelOf(graph: WorkflowGraph, topology: Topology, scope: string): WorkflowGraph {
  const inside = (id: string) => topology.scopeOf.get(id) === scope;
  return {
    nodes: graph.nodes.filter((node) => inside(node.id)),
    edges: graph.edges.filter((edge) => inside(edge.source) && inside(edge.target) && !(edge.source_handle === EACH && topology.byId.get(edge.source)?.kind === 'loop')),
  };
}
