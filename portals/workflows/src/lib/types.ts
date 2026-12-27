/** What the Workflows API answers. The field names are the schema's own. */

export type WorkflowStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
export type ApprovalMode = 'ALWAYS' | 'RISKY' | 'TRUSTED';
export type Concurrency = 'SKIP' | 'QUEUE' | 'ALLOW';
export type InputType = 'TEXT' | 'LONG_TEXT' | 'NUMBER' | 'BOOLEAN' | 'DATE' | 'SELECT' | 'JSON';
export type RunStatus = 'QUEUED' | 'RUNNING' | 'PAUSED' | 'WAITING' | 'SUCCEEDED' | 'FAILED' | 'STOPPED' | 'SKIPPED';
export type RunMode = 'LIVE' | 'TEST';
export type StepStatus = 'RUNNING' | 'WAITING' | 'SUCCEEDED' | 'FAILED' | 'SKIPPED' | 'INTERRUPTED';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';
export type ApprovalKind = 'STEP' | 'CHANGE' | 'DECISION';
export type Verdict = 'PENDING' | 'CORRECT' | 'WRONG';
export type ImprovementStatus = 'NEW' | 'APPLIED' | 'DISMISSED';

export interface FlowNode {
  id: string;
  kind: string;
  title: string;
  notes: string;
  config_json: string;
  x: number;
  y: number;
  exits: string[];
  /** The Duncit tool it runs, as saved; empty when it runs none. */
  tool: string;
}

export interface FlowEdge {
  id: string;
  source: string;
  source_handle: string;
  target: string;
}

export interface InputField {
  key: string;
  label: string;
  type: InputType;
  required: boolean;
  default_value: string;
  help: string;
  options: string[];
}

export interface Issue {
  node_id: string;
  field: string;
  level: 'ERROR' | 'WARNING';
  message: string;
}

export interface TrustedStep {
  node_id: string;
  tool: string;
  by_name: string;
  at: string;
}

export interface Workflow {
  id: string;
  name: string;
  description: string;
  tags: string[];
  status: WorkflowStatus;
  source: string;
  version: number;
  nodes: FlowNode[];
  edges: FlowEdge[];
  inputs: InputField[];
  issues: Issue[];
  approval_mode: ApprovalMode;
  concurrency: Concurrency;
  max_minutes: number;
  notify_on_failure: boolean;
  trusted_steps: TrustedStep[];
  owner_name: string;
  run_count: number;
}

export interface WorkflowRow {
  id: string;
  name: string;
  description: string;
  tags: string[];
  status: WorkflowStatus;
  source: string;
  approval_mode: ApprovalMode;
  owner_name: string;
  run_count: number;
  no_output_count: number;
  success_rate: number | null;
  average_ms: number | null;
  rating: number | null;
  rating_count: number;
  effectiveness: number | null;
  last_run_at: string | null;
  last_status: string;
  next_run_at: string | null;
  updated_at: string;
}

export interface FieldSpec {
  name: string;
  type: string;
  required: boolean;
  template: boolean;
  options: string[];
  min: number | null;
  max: number | null;
  default_json: string;
  help: string;
}

export interface NodeKind {
  kind: string;
  group: string;
  label: string;
  description: string;
  exits: string[];
  fields: FieldSpec[];
}

export interface NodeCatalog {
  kinds: NodeKind[];
  rule_operators: string[];
  pipes: string[];
}

export interface Tool {
  name: string;
  title: string;
  category: string;
  risk: string;
  summary: string;
  risky: boolean;
  always_asks: boolean;
  parameters_json?: string | null;
}

export interface Template {
  key: string;
  name: string;
  description: string;
  area: string;
  node_count: number;
}

export interface RunRow {
  id: string;
  workflow_id: string;
  workflow_name: string;
  status: RunStatus;
  mode: RunMode;
  trigger: string;
  started_by_name: string;
  message: string;
  error_message: string;
  no_output: boolean;
  wait_kind: string;
  resume_at: string | null;
  control: string;
  active_ms: number;
  tokens_used: number;
  tool_calls: number;
  changes: number;
  revert_status: string;
  created_at: string;
  finished_at: string | null;
}

export interface RunStep {
  id: string;
  key: string;
  node_id: string;
  kind: string;
  title: string;
  parent_key: string;
  status: StepStatus;
  attempts: number;
  exit: string;
  input_json: string;
  output_json: string;
  output_cut: boolean;
  no_output: boolean;
  error_code: string;
  error_message: string;
  tool: string;
  risk: string;
  reason: string;
  changed: boolean;
  simulated: boolean;
  tokens_used: number;
  child_run_id: string;
  revert: { status: string; tool: string; message: string } | null;
  started_at: string;
  finished_at: string | null;
  duration_ms: number;
}

export interface Run extends RunRow {
  version: number;
  nodes: FlowNode[];
  edges: FlowEdge[];
  run_as_name: string;
  parent_run_id: string;
  inputs_json: string;
  output_json: string;
  output_cut: boolean;
  error_code: string;
  error_node_id: string;
  reverted_by_name: string;
  steps: RunStep[];
  my_rating: number | null;
}

export interface UndoStep {
  step_id: string;
  title: string;
  tool: string;
  possible: boolean;
  undo_tool: string;
  message: string;
}

export interface NodeStats {
  node_id: string;
  executions: number;
  succeeded: number;
  failed: number;
  waiting: number;
  no_output: number;
  changes: number;
  tokens_used: number;
  success_rate: number | null;
  average_ms: number | null;
  max_ms: number | null;
  last_at: string | null;
  last_status: string;
  last_error: string;
}

export interface Schedule {
  id: string;
  workflow_id: string;
  workflow_name: string;
  workflow_status: string;
  name: string;
  cron: string;
  timezone: string;
  enabled: boolean;
  inputs_json: string;
  starts_at: string | null;
  ends_at: string | null;
  max_runs: number;
  run_count: number;
  next_run_at: string | null;
  last_run_at: string | null;
  last_run_id: string;
  last_note: string;
}

export interface Approval {
  id: string;
  run_id: string;
  workflow_id: string;
  workflow_name: string;
  kind: ApprovalKind;
  title: string;
  message: string;
  tool: string;
  risk: string;
  args_json: string;
  options: { key: string; label: string }[];
  choice: string;
  status: ApprovalStatus;
  expires_at: string;
  decided_by_name: string;
  decided_at: string | null;
  note: string;
  created_at: string;
}

export interface Decision {
  id: string;
  run_id: string;
  workflow_id: string;
  workflow_name: string;
  node_id: string;
  kind: 'DECISION' | 'AGENT_ACTION';
  question: string;
  options: string[];
  choice: string;
  choice_label: string;
  reasoning: string;
  confidence: number | null;
  made_by: string;
  model: string;
  mode: RunMode;
  verdict: Verdict;
  better_choice: string;
  lesson: string;
  reviewed_by_name: string;
  created_at: string;
}

export interface Lesson {
  id: string;
  workflow_id: string;
  workflow_name: string;
  node_id: string;
  text: string;
  active: boolean;
  used_count: number;
  created_by_name: string;
  updated_at: string;
}

export interface Totals {
  runs: number;
  succeeded: number;
  failed: number;
  stopped: number;
  no_output: number;
  tokens_used: number;
  changes: number;
  tool_calls: number;
  success_rate: number | null;
  average_ms: number | null;
}

export interface DecisionTotals {
  total: number;
  correct: number;
  wrong: number;
  pending: number;
  accuracy: number | null;
}

export interface Day {
  date: string;
  runs: number;
  succeeded: number;
  failed: number;
  stopped: number;
  no_output: number;
  average_ms: number;
}

export interface FailureCause {
  code: string;
  count: number;
  message: string;
}

export interface Dashboard {
  totals: Totals;
  decisions: DecisionTotals;
  workflows_total: number;
  workflows_active: number;
  schedules_active: number;
  approvals_waiting: number;
  by_day: Day[];
  top_workflows: { workflow_id: string; name: string; runs: number; failed: number; no_output: number; success_rate: number | null }[];
  failure_causes: FailureCause[];
  waiting: Approval[];
  running: RunRow[];
  upcoming: Schedule[];
  paused: boolean;
}

export interface Insights {
  totals: Totals;
  score: number | null;
  parts: { success_rate: number | null; useful_rate: number | null; rating: number | null; decision_accuracy: number | null };
  rating: number | null;
  rating_count: number;
  decisions: DecisionTotals;
  approvals_approved: number;
  approvals_rejected: number;
  by_day: Day[];
  failure_causes: FailureCause[];
  ratings: { id: string; user_name: string; stars: number; comment: string; created_at: string }[];
}

export interface Improvement {
  id: string;
  title: string;
  detail: string;
  impact: string;
  node_ids: string[];
  status: ImprovementStatus;
  created_at: string;
}

export interface Version {
  id: string;
  version: number;
  note: string;
  node_count: number;
  created_by_name: string;
  created_at: string;
}

export interface Settings {
  paused: boolean;
  paused_by_name: string;
  paused_at: string | null;
  default_model: string;
  allow_agents: boolean;
  max_parallel_runs: number;
  max_runs_per_day: number;
  approval_hours: number;
  retention_days: number;
  notify_approvals_email: boolean;
  always_ask_categories: string[];
  blocked_tools: string[];
}
