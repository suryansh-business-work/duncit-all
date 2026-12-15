import type { Edge, Node } from '@xyflow/react';
import {
  callWorkflowIssueTarget,
  type CallWorkflowGraphDraft,
  type CallWorkflowIssue,
  type CallWorkflowNodeData,
  type CallWorkflowNodeType,
} from '@duncit/forms/schemas';

/**
 * The builder's canvas document and the saved drawing are the same React Flow
 * JSON; these turn one into the other and hang each problem — the client's
 * check or the server's BAD_USER_INPUT `extensions.fields` — on the step,
 * arrow or workflow field its path names.
 */

/** A problem on one step or arrow; `field` is the setting it is about, null for the whole step or arrow. */
export interface ElementIssue {
  field: string | null;
  message: string;
}

export type WorkflowNodeData = { type: CallWorkflowNodeType; settings: CallWorkflowNodeData; issues: ElementIssue[] };
export type WorkflowCanvasNode = Node<WorkflowNodeData, CallWorkflowNodeType>;
export type WorkflowEdgeData = { condition: string; issues: ElementIssue[] };
export type WorkflowCanvasEdge = Edge<WorkflowEdgeData>;

/** An arrow's condition, '' when it has none. */
export const conditionOf = (edge: WorkflowCanvasEdge): string => edge.data?.condition ?? '';

/** The issues hung on an arrow. */
export const edgeIssuesOf = (edge: WorkflowCanvasEdge): ElementIssue[] => edge.data?.issues ?? [];

export function toCanvas(graph: CallWorkflowGraphDraft): { nodes: WorkflowCanvasNode[]; edges: WorkflowCanvasEdge[] } {
  return {
    nodes: graph.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: { x: node.position.x, y: node.position.y },
      deletable: node.type !== 'start',
      data: { type: node.type, settings: { ...node.data }, issues: [] },
    })),
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      data: { condition: edge.data?.condition ?? '', issues: [] },
    })),
  };
}

export function toDraft(nodes: readonly WorkflowCanvasNode[], edges: readonly WorkflowCanvasEdge[]): CallWorkflowGraphDraft {
  return {
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.data.type,
      position: { x: node.position.x, y: node.position.y },
      data: node.data.settings,
    })),
    edges: edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, data: { condition: conditionOf(edge) } })),
  };
}

export interface SortedIssues {
  nodes: Map<string, ElementIssue[]>;
  edges: Map<string, ElementIssue[]>;
  /** A workflow field (name, entry_conditions…) → its message. */
  fields: Record<string, string>;
  /** Problems with the drawing as a whole. */
  graph: string[];
}

const push = (map: Map<string, ElementIssue[]>, id: string, issue: ElementIssue) => map.set(id, [...(map.get(id) ?? []), issue]);

/** Each issue on what its path names; a step or arrow that no longer exists falls back to the drawing. */
export function sortIssues(issues: readonly CallWorkflowIssue[], draft: CallWorkflowGraphDraft): SortedIssues {
  const sorted: SortedIssues = { nodes: new Map(), edges: new Map(), fields: {}, graph: [] };
  for (const issue of issues) {
    const target = callWorkflowIssueTarget(issue.field);
    if (target.scope === 'field') {
      sorted.fields[target.name] = issue.message;
      continue;
    }
    if (target.scope === 'graph') {
      sorted.graph.push(issue.message);
      continue;
    }
    const element = (target.scope === 'node' ? draft.nodes : draft.edges)[target.index];
    if (element) push(target.scope === 'node' ? sorted.nodes : sorted.edges, element.id, { field: target.field, message: issue.message });
    else sorted.graph.push(issue.message);
  }
  return sorted;
}

/** Where a step added with the keyboard lands: under the lowest step, in the start's column. */
export function nextPosition(nodes: readonly WorkflowCanvasNode[]): { x: number; y: number } {
  if (!nodes.length) return { x: 0, y: 0 };
  const lowest = Math.max(...nodes.map((node) => node.position.y));
  return { x: nodes[0].position.x, y: lowest + 140 };
}

/** The messages one element shows for a setting, newest server words first. */
export const issueFor = (issues: readonly ElementIssue[], field: string): string | undefined =>
  issues.find((issue) => issue.field === field)?.message;
