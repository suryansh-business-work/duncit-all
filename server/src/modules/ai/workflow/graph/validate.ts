import type { JsonSchema } from '@microservices/mcp/catalog/json-schema';
import { META_PARAMS } from '@microservices/mcp/mcp.constants';
import { WORKFLOW_LIMITS } from '../workflow.constants';
import type { IssueLevel, WorkflowGraph, WorkflowInput, WorkflowIssue, WorkflowNode } from './graph.types';
import { actionProblems, actionTool } from './actions';
import { exitsOf, fieldsOf, nodeKind, optionRows, RULE_OPERATORS, type FieldSpec } from './nodeKinds';
import { reachable, topologyOf, type Topology } from './topology';
import { isEmpty, referencesIn, ruleRows } from './values';

/**
 * Whether a drawing can run, and what to fix. ERRORs stop a run; WARNINGs are
 * shown and nothing more. The server is the authority: the console and an AI
 * client both get these issues back with every save.
 */

export interface ToolInfo {
  name: string;
  /** Why the workflow may not use it, or null. */
  refusal: string | null;
  parameters: JsonSchema;
}

export interface GraphLookups {
  tool(name: string): ToolInfo | null;
  /** The workflow's own id, so it cannot run itself. */
  workflowId?: string;
}

const ID_RE = /^[A-Za-z]\w{0,39}$/;
const NAME_RE = /^[A-Za-z_]\w{0,39}$/;
const ROOTS = new Set(['input', 'steps', 'vars', 'item', 'index', 'run', 'now', 'today', 'data', 'output', 'args', 'event']);
const META: readonly string[] = META_PARAMS;

class Issues {
  readonly list: WorkflowIssue[] = [];
  add(node_id: string, message: string, field = '', level: IssueLevel = 'ERROR'): void {
    this.list.push({ node_id, field, level, message });
  }
  warn(node_id: string, message: string, field = ''): void {
    this.add(node_id, message, field, 'WARNING');
  }
}

function checkNumber(field: FieldSpec, value: unknown): string | null {
  const number = Number(value);
  if (!Number.isFinite(number)) return 'must be a number';
  if (field.min !== undefined && number < field.min) return `must be ${field.min} or more`;
  if (field.max !== undefined && number > field.max) return `must be ${field.max} or less`;
  return null;
}

function checkOptions(value: unknown): string | null {
  const rows = optionRows(value);
  if (rows.length === 0) return 'needs at least one option';
  if (rows.some((row) => !NAME_RE.test(row.key))) return 'has an option whose key is not a name (letters, numbers and _)';
  if (new Set(rows.map((row) => row.key)).size !== rows.length) return 'has two options with the same key';
  return rows.some((row) => ['other', 'error', 'empty'].includes(row.key)) ? 'uses other, error or empty as a key; those exits are reserved' : null;
}

function checkRules(value: unknown): string | null {
  const rows = ruleRows(value);
  if (rows.length === 0) return 'needs at least one rule';
  return rows.some((row) => !(RULE_OPERATORS as readonly string[]).includes(row.operator)) ? 'has a rule with an unknown comparison' : null;
}

/** What is wrong with one setting, or null. */
function checkField(field: FieldSpec, value: unknown): string | null {
  if (isEmpty(value) && typeof value !== 'boolean' && typeof value !== 'number') return field.required ? 'is required' : null;
  switch (field.type) {
    case 'NUMBER':
      return checkNumber(field, value);
    case 'SELECT':
      return field.options?.includes(String(value)) ? null : `must be one of ${field.options?.join(', ')}`;
    case 'OPTIONS':
      return checkOptions(value);
    case 'RULES':
      return checkRules(value);
    case 'ARGS':
      return value !== null && typeof value === 'object' && !Array.isArray(value) ? null : 'must be an object';
    case 'LIST':
      return Array.isArray(value) ? null : 'must be a list';
    default:
      return null;
  }
}

/** Required arguments the step leaves out, as `input.title`. */
function missingArgs(schema: JsonSchema, args: Record<string, unknown>, prefix = ''): string[] {
  return (schema.required ?? [])
    .filter((key) => prefix !== '' || !META.includes(key))
    .flatMap((key) => {
      const child = schema.properties?.[key];
      const value = args[key];
      if (value === undefined || value === null || value === '') return [`${prefix}${key}`];
      const nested = child?.type === 'object' && child.properties && typeof value === 'object' && !Array.isArray(value);
      return nested ? missingArgs(child, value as Record<string, unknown>, `${prefix}${key}.`) : [];
    });
}

function checkTool(node: WorkflowNode, lookups: GraphLookups, issues: Issues): void {
  const name = String(node.config.tool ?? '');
  if (!name) return;
  const tool = lookups.tool(name);
  if (!tool) {
    issues.add(node.id, `There is no tool called ${name}.`, 'tool');
    return;
  }
  if (tool.refusal) issues.add(node.id, tool.refusal, 'tool');
  const args = (node.config.args ?? {}) as Record<string, unknown>;
  const missing = missingArgs(tool.parameters, args);
  if (missing.length) issues.add(node.id, `${name} needs: ${missing.join(', ')}.`, 'args');
  const known = Object.keys(tool.parameters.properties ?? {});
  const unknown = Object.keys(args).filter((key) => !known.includes(key) || META.includes(key));
  if (unknown.length) issues.add(node.id, `${name} does not take: ${unknown.join(', ')}.`, 'args');
  const undo = String(node.config.undo_tool ?? '');
  if (undo && !lookups.tool(undo)) issues.add(node.id, `There is no tool called ${undo}.`, 'undo_tool');
}

/** A social step: what its settings leave out, and whether this person may use the tool behind it. */
function checkAction(node: WorkflowNode, name: string, lookups: GraphLookups, issues: Issues): void {
  for (const { field, message } of actionProblems(node.kind, node.config)) issues.add(node.id, message, field);
  const tool = lookups.tool(name);
  if (!tool) issues.add(node.id, `There is no tool called ${name}.`);
  else if (tool.refusal) issues.add(node.id, tool.refusal);
}

/** A workflow that starts by itself has nobody to fill in its inputs, and must say where on WhatsApp it listens. */
function checkTrigger(start: WorkflowNode, inputs: readonly WorkflowInput[], issues: Issues): void {
  const { starts_on: on, chats } = start.config;
  if (isEmpty(on) || on === 'HAND') return;
  if (on === 'WHATSAPP_MESSAGE' && isEmpty(chats)) issues.add(start.id, 'Name at least one WhatsApp chat to listen to.', 'chats');
  for (const input of inputs) {
    if (input.required && isEmpty(input.default_value)) issues.add(start.id, `${input.label || input.key} needs a default value: a message that starts the workflow cannot fill it in.`);
  }
}

function checkNode(node: WorkflowNode, lookups: GraphLookups, issues: Issues): void {
  if (!ID_RE.test(node.id)) issues.add(node.id, 'Its id must start with a letter and hold only letters, numbers and _.');
  const kind = nodeKind(node.kind);
  if (!kind) {
    issues.add(node.id, `There is no step kind called ${node.kind}.`);
    return;
  }
  for (const field of fieldsOf(kind)) {
    const problem = checkField(field, node.config[field.name]);
    if (problem) issues.add(node.id, `${kind.label}: ${field.name} ${problem}.`, field.name);
  }
  if (node.kind === 'tool') checkTool(node, lookups, issues);
  const action = actionTool(node.kind, node.config);
  if (action) checkAction(node, action, lookups, issues);
  if (node.kind === 'set_variable' && node.config.name && !NAME_RE.test(String(node.config.name))) {
    issues.add(node.id, 'The name may hold only letters, numbers and _.', 'name');
  }
  if (node.kind === 'subflow' && lookups.workflowId && node.config.workflow_id === lookups.workflowId) {
    issues.add(node.id, 'A workflow cannot run itself.', 'workflow_id');
  }
}

function checkEdges(graph: WorkflowGraph, topology: Topology, issues: Issues): void {
  for (const edge of graph.edges) {
    const source = topology.byId.get(edge.source);
    if (!source || !topology.byId.has(edge.target)) {
      issues.add(edge.source, 'An arrow leads from or to a step that is not there.');
    } else if (!exitsOf(source.kind, source.config).includes(edge.source_handle)) {
      issues.add(edge.source, `An arrow leaves by "${edge.source_handle}", which this step does not have.`);
    }
    if (topology.byId.get(edge.target)?.kind === 'start') issues.add(edge.target, 'Nothing can lead into Start.');
  }
}

/** A reference must name an input that exists, or a step that runs before this one. */
function checkReferences(graph: WorkflowGraph, inputs: readonly WorkflowInput[], topology: Topology, issues: Issues): void {
  const keys = new Set(inputs.map((input) => input.key));
  for (const node of graph.nodes) {
    const before = new Set([...topology.byId.keys()].filter((id) => id !== node.id && reachable([id], topology.outgoing).has(node.id)));
    // What a loop collects is what its own steps answered.
    if (node.kind === 'loop') for (const id of reachable([node.id], topology.outgoing)) before.add(id);
    for (const path of new Set(referencesIn(node.config))) {
      const [root, name] = path.split('.');
      if (!ROOTS.has(root)) issues.warn(node.id, `{{${path}}} reads nothing: start with input, steps, vars, event or item.`);
      else if (root === 'input' && name && !keys.has(name)) issues.warn(node.id, `{{${path}}}: the workflow has no input called ${name}.`);
      else if (root === 'steps' && name && !before.has(name)) issues.warn(node.id, `{{${path}}}: no step called ${name} runs before this one.`);
      else if (root === 'item' && topology.scopeOf.get(node.id) === '' && node.kind !== 'transform') issues.warn(node.id, '{{item}} is only there inside a For each.');
    }
  }
}

export function validateGraph(graph: WorkflowGraph, inputs: readonly WorkflowInput[], lookups: GraphLookups): WorkflowIssue[] {
  const issues = new Issues();
  if (graph.nodes.length > WORKFLOW_LIMITS.maxNodes) issues.add('', `A workflow can hold ${WORKFLOW_LIMITS.maxNodes} steps at most.`);
  if (graph.edges.length > WORKFLOW_LIMITS.maxEdges) issues.add('', `A workflow can hold ${WORKFLOW_LIMITS.maxEdges} arrows at most.`);
  const seen = new Set<string>();
  for (const node of graph.nodes) {
    if (seen.has(node.id)) issues.add(node.id, 'Two steps have the same id.');
    seen.add(node.id);
    checkNode(node, lookups, issues);
  }
  const topology = topologyOf(graph);
  checkEdges(graph, topology, issues);
  for (const id of topology.cyclic) issues.add(id, 'The arrows go round in a circle. Use For each to repeat steps.');
  for (const id of topology.tangled) issues.add(id, 'A step inside a For each cannot also be reached from outside it, or lead outside it.');
  const starts = graph.nodes.filter((node) => node.kind === 'start');
  if (starts.length !== 1) issues.add(starts[1]?.id ?? '', starts.length ? 'There can be only one Start.' : 'Add a Start step.');
  if (starts.length === 1) {
    const reached = reachable([starts[0].id], topology.outgoing);
    for (const node of graph.nodes) if (node.kind !== 'note' && !reached.has(node.id)) issues.warn(node.id, 'Nothing leads here, so it never runs.');
    if (reached.size < 2) issues.add(starts[0].id, 'Connect Start to a step.');
    checkTrigger(starts[0], inputs, issues);
  }
  checkReferences(graph, inputs, topology, issues);
  return issues.list;
}

export const hasErrors = (issues: readonly WorkflowIssue[]): boolean => issues.some((issue) => issue.level === 'ERROR');
