import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { WorkflowEdge, WorkflowInput, WorkflowNode } from '../graph/graph.types';
import {
  RUN_CONTROLS,
  RUN_MODES,
  RUN_STATUSES,
  RUN_TRIGGERS,
  REVERT_STATUSES,
  STEP_STATUSES,
  type RevertStatus,
  type RunControl,
  type RunMode,
  type RunStatus,
  type RunTrigger,
  type StepStatus,
} from '../workflow.constants';

/** One run: the drawing as it was, what it was started with, where it is and how it ended. */
export interface IWorkflowRun extends Document {
  _id: Types.ObjectId;
  workflow_id: Types.ObjectId;
  workflow_name: string;
  version: number;
  graph: { nodes: WorkflowNode[]; edges: WorkflowEdge[]; inputs: WorkflowInput[] };
  mode: RunMode;
  status: RunStatus;
  trigger: RunTrigger;
  /** Who started it, and whose permissions it has. */
  started_by: string;
  run_as: string;
  schedule_id: string;
  parent_run_id: string;
  depth: number;
  inputs: Record<string, unknown>;
  /** The message or comment that started it, read as {{event.*}}; null for every other run. */
  event: Record<string, unknown> | null;
  output: unknown;
  /** Ended well but with nothing to show. */
  no_output: boolean;
  message: string;
  error_code: string;
  error_message: string;
  error_node_id: string;
  /** What a WAITING run waits for: APPROVAL or DELAY. */
  wait_kind: string;
  resume_at: Date | null;
  control: RunControl;
  worker_id: string;
  lease_until: Date | null;
  recoveries: number;
  tokens: number;
  tool_calls: number;
  changes: number;
  /** Time spent working: waiting, pausing and queueing left out. */
  active_ms: number;
  /** When the work that is going on began; its time is added to active_ms when it ends. */
  working_since: Date | null;
  started_at: Date | null;
  finished_at: Date | null;
  revert_status: RevertStatus;
  reverted_by: string;
  reverted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const runSchema = new Schema<IWorkflowRun>(
  {
    workflow_id: { type: Schema.Types.ObjectId, required: true },
    workflow_name: { type: String, default: '' },
    version: { type: Number, default: 1 },
    graph: { type: Schema.Types.Mixed, required: true },
    mode: { type: String, enum: RUN_MODES, default: 'LIVE' },
    status: { type: String, enum: RUN_STATUSES, default: 'QUEUED' },
    trigger: { type: String, enum: RUN_TRIGGERS, default: 'MANUAL' },
    started_by: { type: String, default: '' },
    run_as: { type: String, required: true },
    schedule_id: { type: String, default: '' },
    parent_run_id: { type: String, default: '' },
    depth: { type: Number, default: 0 },
    inputs: { type: Schema.Types.Mixed, default: {} },
    event: { type: Schema.Types.Mixed, default: null },
    output: { type: Schema.Types.Mixed, default: null },
    no_output: { type: Boolean, default: false },
    message: { type: String, default: '' },
    error_code: { type: String, default: '' },
    error_message: { type: String, default: '' },
    error_node_id: { type: String, default: '' },
    wait_kind: { type: String, default: '' },
    resume_at: { type: Date, default: null },
    control: { type: String, enum: RUN_CONTROLS, default: 'NONE' },
    worker_id: { type: String, default: '' },
    lease_until: { type: Date, default: null },
    recoveries: { type: Number, default: 0 },
    tokens: { type: Number, default: 0 },
    tool_calls: { type: Number, default: 0 },
    changes: { type: Number, default: 0 },
    active_ms: { type: Number, default: 0 },
    working_since: { type: Date, default: null },
    started_at: { type: Date, default: null },
    finished_at: { type: Date, default: null },
    revert_status: { type: String, enum: REVERT_STATUSES, default: 'NONE' },
    reverted_by: { type: String, default: '' },
    reverted_at: { type: Date, default: null },
  },
  { collection: 'workflow_runs', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false }
);
runSchema.index({ workflow_id: 1, created_at: -1 });
runSchema.index({ status: 1, resume_at: 1 });
runSchema.index({ status: 1, lease_until: 1 });
runSchema.index({ created_at: -1 });

export interface StepRevert {
  status: 'REVERTED' | 'FAILED' | 'NOT_POSSIBLE';
  tool: string;
  message: string;
  at: Date;
}

/** What became of one step in one run. `key` is its place: `send`, or `each[2]/send` inside a loop. */
export interface IWorkflowStep extends Document {
  _id: Types.ObjectId;
  run_id: Types.ObjectId;
  workflow_id: Types.ObjectId;
  key: string;
  node_id: string;
  kind: string;
  title: string;
  /** The step an agent's own action belongs to. */
  parent_key: string;
  status: StepStatus;
  attempts: number;
  exit: string;
  input: unknown;
  output: unknown;
  no_output: boolean;
  error_code: string;
  error_message: string;
  tool: string;
  risk: string;
  reason: string;
  /** It changed, or was about to change, data. */
  changed: boolean;
  /** A change went out and no answer came back yet. */
  in_flight: boolean;
  simulated: boolean;
  tokens: number;
  approval_id: string;
  decision_id: string;
  child_run_id: string;
  resume_at: Date | null;
  /** Where an agent's conversation got to. */
  state: unknown;
  revert: StepRevert | null;
  started_at: Date;
  finished_at: Date | null;
  duration_ms: number;
}

const revertSchema = new Schema<StepRevert>(
  { status: { type: String, required: true }, tool: { type: String, default: '' }, message: { type: String, default: '' }, at: { type: Date, default: Date.now } },
  { _id: false }
);

const stepSchema = new Schema<IWorkflowStep>(
  {
    run_id: { type: Schema.Types.ObjectId, required: true },
    workflow_id: { type: Schema.Types.ObjectId, required: true },
    key: { type: String, required: true },
    node_id: { type: String, required: true },
    kind: { type: String, required: true },
    title: { type: String, default: '' },
    parent_key: { type: String, default: '' },
    status: { type: String, enum: STEP_STATUSES, default: 'RUNNING' },
    attempts: { type: Number, default: 1 },
    exit: { type: String, default: '' },
    input: { type: Schema.Types.Mixed, default: null },
    output: { type: Schema.Types.Mixed, default: null },
    no_output: { type: Boolean, default: false },
    error_code: { type: String, default: '' },
    error_message: { type: String, default: '' },
    tool: { type: String, default: '' },
    risk: { type: String, default: '' },
    reason: { type: String, default: '' },
    changed: { type: Boolean, default: false },
    in_flight: { type: Boolean, default: false },
    simulated: { type: Boolean, default: false },
    tokens: { type: Number, default: 0 },
    approval_id: { type: String, default: '' },
    decision_id: { type: String, default: '' },
    child_run_id: { type: String, default: '' },
    resume_at: { type: Date, default: null },
    state: { type: Schema.Types.Mixed, default: null },
    revert: { type: revertSchema, default: null },
    started_at: { type: Date, default: Date.now },
    finished_at: { type: Date, default: null },
    duration_ms: { type: Number, default: 0 },
  },
  { collection: 'workflow_run_steps', minimize: false }
);
stepSchema.index({ run_id: 1, key: 1 }, { unique: true });
stepSchema.index({ workflow_id: 1, node_id: 1, started_at: -1 });

export const WorkflowRunModel: mongoose.Model<IWorkflowRun> = mongoose.models.WorkflowRun ?? mongoose.model<IWorkflowRun>('WorkflowRun', runSchema);
export const WorkflowStepModel: mongoose.Model<IWorkflowStep> = mongoose.models.WorkflowRunStep ?? mongoose.model<IWorkflowStep>('WorkflowRunStep', stepSchema);
