import type { Translate } from './translate';
import {
  CALL_WORKFLOW_LIMITS as L,
  CALL_WORKFLOW_REQUIRED,
  type CallWorkflowEdgeDraft,
  type CallWorkflowGraphDraft,
  type CallWorkflowIssue,
  type CallWorkflowNodeDraft,
  type CallWorkflowNodeType,
} from './call-workflow';

/**
 * The drawing-wide rules of a call workflow, in the server's order and at the
 * server's `field` paths (graph.nodes.3.data.text, graph.edges.2.data.condition…):
 * 2 to 60 steps and 1 to 150 arrows; unique ids; every step filled in; arrows
 * between steps that exist, never back to their own step, into the start, out
 * of an end or twice between the same two steps; a condition on every arrow of
 * a step with several; exactly one start that reaches every step. As on the
 * server, the shape is only checked once every step and arrow is sound.
 */

const at = (field: string, message: string): CallWorkflowIssue => ({ field, message });
const key = (name: string) => `crm.callWorkflow.validation.${name}`;

function countIssues(graph: CallWorkflowGraphDraft, t: Translate): CallWorkflowIssue[] {
  const issues: CallWorkflowIssue[] = [];
  if (graph.nodes.length < 2) issues.push(at('graph.nodes', t(key('tooFewNodes'))));
  if (graph.nodes.length > L.nodes) issues.push(at('graph.nodes', t(key('tooManyNodes'), { vars: { max: L.nodes } })));
  if (graph.edges.length < 1) issues.push(at('graph.edges', t(key('tooFewEdges'))));
  if (graph.edges.length > L.edges) issues.push(at('graph.edges', t(key('tooManyEdges'), { vars: { max: L.edges } })));
  return issues;
}

function idIssues(ids: readonly string[], list: 'nodes' | 'edges', t: Translate): CallWorkflowIssue[] {
  const seen = new Set<string>();
  return ids.flatMap((id, index) => {
    const path = `graph.${list}.${index}.id`;
    const issues: CallWorkflowIssue[] = [];
    if (!id.trim() || id.length > L.id) issues.push(at(path, t(key('idInvalid'), { vars: { max: L.id } })));
    if (seen.has(id)) issues.push(at(path, t(key('duplicateId'), { vars: { id } })));
    seen.add(id);
    return issues;
  });
}

const tooLong = (value: string | null | undefined, limit: number) => (value?.trim().length ?? 0) > limit;

function nodeIssues(node: CallWorkflowNodeDraft, index: number, t: Translate): CallWorkflowIssue[] {
  const path = `graph.nodes.${index}.data`;
  const data = node.data;
  const issues: CallWorkflowIssue[] = [];
  const rule = CALL_WORKFLOW_REQUIRED[node.type];
  if (rule && !data[rule.field]?.trim()) issues.push(at(`${path}.${rule.field}`, t(rule.key)));
  if (data.action === 'set_lead_stage' && !data.stage?.trim()) issues.push(at(`${path}.stage`, t(key('actionStage'))));
  if (tooLong(data.label, L.label)) issues.push(at(`${path}.label`, t(key('labelTooLong'), { vars: { max: L.label } })));
  if (tooLong(data.text, L.text)) issues.push(at(`${path}.text`, t(key('textTooLong'), { vars: { max: L.text } })));
  if (tooLong(data.note, L.text)) issues.push(at(`${path}.note`, t(key('noteTooLong'), { vars: { max: L.text } })));
  return issues;
}

function edgeIssues(edge: CallWorkflowEdgeDraft, index: number, types: Map<string, CallWorkflowNodeType>, t: Translate): CallWorkflowIssue[] {
  const path = `graph.edges.${index}`;
  if (tooLong(edge.data?.condition, L.condition)) return [at(`${path}.data.condition`, t(key('conditionTooLong'), { vars: { max: L.condition } }))];
  if (!types.has(edge.source)) return [at(`${path}.source`, t(key('noNode'), { vars: { id: edge.source } }))];
  if (!types.has(edge.target)) return [at(`${path}.target`, t(key('noNode'), { vars: { id: edge.target } }))];
  if (edge.source === edge.target) return [at(`${path}.target`, t(key('selfLoop')))];
  if (types.get(edge.target) === 'start') return [at(`${path}.target`, t(key('intoStart')))];
  if (types.get(edge.source) === 'end') return [at(`${path}.source`, t(key('outOfEnd')))];
  return [];
}

/** A step with several ways out must say when to take each; no two arrows join the same two steps. */
function branchIssues(edges: readonly CallWorkflowEdgeDraft[], t: Translate): CallWorkflowIssue[] {
  const seen = new Set<string>();
  const branching = new Set<string>();
  for (const edge of edges) {
    if (seen.has(edge.source)) branching.add(edge.source);
    seen.add(edge.source);
  }
  const pairs = new Set<string>();
  return edges.flatMap((edge, index) => {
    const issues: CallWorkflowIssue[] = [];
    if (branching.has(edge.source) && !edge.data?.condition?.trim()) {
      issues.push(at(`graph.edges.${index}.data.condition`, t(key('branchCondition'), { vars: { id: edge.source } })));
    }
    const pair = `${edge.source}>${edge.target}`;
    if (pairs.has(pair)) issues.push(at(`graph.edges.${index}`, t(key('duplicateEdge'), { vars: { from: edge.source, to: edge.target } })));
    pairs.add(pair);
    return issues;
  });
}

/** Every step the start reaches by following arrows. */
export function callWorkflowReachable(start: string, edges: readonly { source: string; target: string }[]): Set<string> {
  const reached = new Set<string>([start]);
  let frontier = [start];
  while (frontier.length > 0) {
    const next = edges.filter((edge) => frontier.includes(edge.source) && !reached.has(edge.target)).map((edge) => edge.target);
    next.forEach((id) => reached.add(id));
    frontier = next;
  }
  return reached;
}

function shapeIssues(graph: CallWorkflowGraphDraft, t: Translate): CallWorkflowIssue[] {
  const starts = graph.nodes.filter((node) => node.type === 'start');
  const [start, ...others] = starts;
  if (!start || others.length > 0) return [at('graph.nodes', t(key('startCount'), { vars: { count: starts.length } }))];
  const reached = callWorkflowReachable(start.id, graph.edges);
  return graph.nodes.flatMap((node, index) => (reached.has(node.id) ? [] : [at(`graph.nodes.${index}`, t(key('unreachable'), { vars: { id: node.id } }))]));
}

/** Everything wrong with a drawing, empty when the server would take it. */
export function callWorkflowGraphIssues(graph: CallWorkflowGraphDraft, t: Translate): CallWorkflowIssue[] {
  const counted = countIssues(graph, t);
  if (counted.length) return counted;
  const types = new Map(graph.nodes.map((node) => [node.id, node.type]));
  const issues = [
    ...idIssues(graph.nodes.map((node) => node.id), 'nodes', t),
    ...idIssues(graph.edges.map((edge) => edge.id), 'edges', t),
    ...graph.nodes.flatMap((node, index) => nodeIssues(node, index, t)),
    ...graph.edges.flatMap((edge, index) => edgeIssues(edge, index, types, t)),
  ];
  return issues.length ? issues : [...branchIssues(graph.edges, t), ...shapeIssues(graph, t)];
}

const isIssue = (value: unknown): value is CallWorkflowIssue =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as CallWorkflowIssue).field === 'string' &&
  typeof (value as CallWorkflowIssue).message === 'string';

/**
 * The `{ field, message }` list a refused saveCrmCallWorkflow carries in its
 * BAD_USER_INPUT `extensions.fields`; empty for any other error. Takes the
 * first GraphQL error's `extensions`, however the client exposes them.
 */
export function callWorkflowIssuesFrom(extensions: unknown): CallWorkflowIssue[] {
  const fields = (extensions as { code?: unknown; fields?: unknown } | null | undefined) ?? {};
  if (fields.code !== 'BAD_USER_INPUT' || !Array.isArray(fields.fields)) return [];
  return fields.fields.filter(isIssue);
}

/** What one issue's `field` points at: a step or arrow by its index, a workflow field, or the drawing as a whole. */
export type CallWorkflowIssueTarget =
  | { scope: 'node' | 'edge'; index: number; field: string | null }
  | { scope: 'field'; name: string }
  | { scope: 'graph' };

/** Reads a server or client `field` path such as `graph.edges.3.data.condition`. */
export function callWorkflowIssueTarget(field: string): CallWorkflowIssueTarget {
  const parts = field.split('.');
  const dot = field.indexOf('.');
  const head = dot === -1 ? field : field.slice(0, dot);
  if (head !== 'graph') return { scope: 'field', name: head };
  const index = Number(parts[2]);
  if ((parts[1] !== 'nodes' && parts[1] !== 'edges') || !Number.isInteger(index)) return { scope: 'graph' };
  return { scope: parts[1] === 'nodes' ? 'node' : 'edge', index, field: parts.length > 3 ? field.slice(field.lastIndexOf('.') + 1) : null };
}
