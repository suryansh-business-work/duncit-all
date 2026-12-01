/** A workflow's drawing: its steps, the arrows between them and what it asks for before it starts. */

export interface WorkflowNode {
  id: string;
  kind: string;
  title: string;
  notes: string;
  config: Record<string, unknown>;
  x: number;
  y: number;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  /** The exit it leaves by: `next`, `yes`, `error` … */
  source_handle: string;
  target: string;
}

export const INPUT_TYPES = ['TEXT', 'LONG_TEXT', 'NUMBER', 'BOOLEAN', 'DATE', 'SELECT', 'JSON'] as const;
export type WorkflowInputType = (typeof INPUT_TYPES)[number];

/** One value a run is started with, read by steps as {{input.key}}. */
export interface WorkflowInput {
  key: string;
  label: string;
  type: WorkflowInputType;
  required: boolean;
  default_value: string;
  help: string;
  options: string[];
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export type IssueLevel = 'ERROR' | 'WARNING';

export interface WorkflowIssue {
  node_id: string;
  field: string;
  level: IssueLevel;
  message: string;
}

/** One row of a condition: a value, how to compare it, and with what. */
export interface RuleRow {
  left: string;
  operator: string;
  right: string;
}

export interface OptionRow {
  key: string;
  label: string;
  /** When to pick it (decision) or the value it matches (switch). */
  when: string;
}
