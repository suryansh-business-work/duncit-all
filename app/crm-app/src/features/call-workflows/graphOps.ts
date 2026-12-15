import {
  callWorkflowIssueTarget,
  nextCallWorkflowId,
  type CallWorkflowEdgeDraft,
  type CallWorkflowGraphDraft,
  type CallWorkflowIssue,
  type CallWorkflowNodeData,
  type CallWorkflowNodeType,
} from '@duncit/forms/schemas';

/**
 * Editing a call workflow's drawing on the phone, where there is no canvas:
 * add a step (connected from another), change it, remove it with its
 * branches, and add, change or remove a branch. Positions are kept as stored;
 * a new step goes under the others (x 0, y index × 120), so the portal's
 * canvas shows it in a sensible place. Ids come from the shared
 * nextCallWorkflowId, as the portal makes them.
 */

export const STEP_SPACING = 120;

const conditionData = (condition: string) =>
  condition.trim() ? { condition: condition.trim() } : {};

/** Adds a branch from `source` to `target`. */
export function connect(
  graph: CallWorkflowGraphDraft,
  source: string,
  target: string,
  condition = '',
): CallWorkflowGraphDraft {
  const id = nextCallWorkflowId(
    'edge',
    graph.edges.map((edge) => edge.id),
  );
  return {
    ...graph,
    edges: [...graph.edges, { id, source, target, data: conditionData(condition) }],
  };
}

/** Adds a step of `type` under the others, connected from `from`. */
export function addStep(
  graph: CallWorkflowGraphDraft,
  type: CallWorkflowNodeType,
  from: string,
): { graph: CallWorkflowGraphDraft; id: string } {
  const id = nextCallWorkflowId(
    type,
    graph.nodes.map((step) => step.id),
  );
  const position = { x: 0, y: graph.nodes.length * STEP_SPACING };
  const added = { ...graph, nodes: [...graph.nodes, { id, type, position, data: {} }] };
  return { graph: connect(added, from, id), id };
}

export function updateStep(
  graph: CallWorkflowGraphDraft,
  id: string,
  data: CallWorkflowNodeData,
): CallWorkflowGraphDraft {
  return {
    ...graph,
    nodes: graph.nodes.map((step) => (step.id === id ? { ...step, data } : step)),
  };
}

/** Removes a step and every branch into or out of it. */
export function removeStep(graph: CallWorkflowGraphDraft, id: string): CallWorkflowGraphDraft {
  return {
    nodes: graph.nodes.filter((step) => step.id !== id),
    edges: graph.edges.filter((edge) => edge.source !== id && edge.target !== id),
  };
}

export function updateBranch(
  graph: CallWorkflowGraphDraft,
  id: string,
  target: string,
  condition: string,
): CallWorkflowGraphDraft {
  return {
    ...graph,
    edges: graph.edges.map((edge) =>
      edge.id === id ? { ...edge, target, data: conditionData(condition) } : edge,
    ),
  };
}

export function removeBranch(graph: CallWorkflowGraphDraft, id: string): CallWorkflowGraphDraft {
  return { ...graph, edges: graph.edges.filter((edge) => edge.id !== id) };
}

/** A step's branches, in the drawing's order. */
export const branchesOf = (graph: CallWorkflowGraphDraft, source: string) =>
  graph.edges.filter((edge) => edge.source === source);

/**
 * The steps a branch from `source` may lead to: not itself, not the start,
 * and not one it already leads to (except the branch being edited's own).
 */
export function branchTargets(
  graph: CallWorkflowGraphDraft,
  source: string,
  editing?: CallWorkflowEdgeDraft,
) {
  const taken = new Set(
    branchesOf(graph, source)
      .filter((edge) => edge.id !== editing?.id)
      .map((edge) => edge.target),
  );
  return graph.nodes.filter(
    (step) => step.id !== source && step.type !== 'start' && !taken.has(step.id),
  );
}

/** Problems grouped where they are shown: the whole drawing, one step, one branch. */
export interface GraphErrors {
  general: string[];
  steps: Record<string, string[]>;
  branches: Record<string, string[]>;
}

export const NO_GRAPH_ERRORS: GraphErrors = { general: [], steps: {}, branches: {} };

const push = (bucket: Record<string, string[]>, id: string, message: string) => {
  bucket[id] = [...(bucket[id] ?? []), message];
};

/**
 * Sorts the drawing's issues (the phone's own check or the server's, at paths
 * such as graph.nodes.2.data.text) onto the step or branch they name; the
 * workflow's own fields are left to its form.
 */
export function groupIssues(
  issues: readonly CallWorkflowIssue[],
  graph: CallWorkflowGraphDraft,
): GraphErrors {
  const out: GraphErrors = { general: [], steps: {}, branches: {} };
  for (const issue of issues) {
    const target = callWorkflowIssueTarget(issue.field);
    if (target.scope === 'field') continue;
    const step = target.scope === 'node' ? graph.nodes[target.index] : undefined;
    const branch = target.scope === 'edge' ? graph.edges[target.index] : undefined;
    if (step) push(out.steps, step.id, issue.message);
    else if (branch) push(out.branches, branch.id, issue.message);
    else out.general.push(issue.message);
  }
  return out;
}
