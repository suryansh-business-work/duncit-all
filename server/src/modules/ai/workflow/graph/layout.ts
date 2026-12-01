import type { WorkflowGraph, WorkflowNode } from './graph.types';
import { topologyOf } from './topology';

/**
 * Places the steps left to right by how many steps lead to them, top to bottom
 * in drawing order. Used for what an AI builds (it names no positions) and for
 * the console's Tidy button.
 */

const COLUMN = 340;
const ROW = 210;
const ORIGIN = 40;

export function autoLayout(graph: WorkflowGraph): WorkflowNode[] {
  const { incoming, cyclic } = topologyOf(graph);
  const depth = new Map<string, number>();
  const depthOf = (id: string): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    // Steps on a circle keep column 0: the drawing is invalid anyway.
    if (cyclic.has(id)) return 0;
    const value = Math.max(-1, ...(incoming.get(id) ?? []).map((edge) => depthOf(edge.source))) + 1;
    depth.set(id, value);
    return value;
  };
  const rows = new Map<number, number>();
  return graph.nodes.map((node) => {
    const column = node.kind === 'note' ? 0 : depthOf(node.id);
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    return { ...node, x: ORIGIN + column * COLUMN, y: ORIGIN + row * ROW };
  });
}

/** Whether anything was placed: an AI-made drawing has every step at 0,0. */
export const isUnplaced = (nodes: readonly WorkflowNode[]): boolean => nodes.length > 1 && nodes.every((node) => node.x === 0 && node.y === 0);
