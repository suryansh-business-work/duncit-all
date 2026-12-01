import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  APPROVAL_KINDS,
  APPROVAL_STATUSES,
  DECISION_KINDS,
  DECISION_MAKERS,
  DECISION_VERDICTS,
  type ApprovalKind,
  type ApprovalStatus,
  type DecisionKind,
  type DecisionMaker,
  type DecisionVerdict,
} from '../workflow.constants';

/** When a workflow starts by itself. Its runs have the permissions of whoever owns the workflow. */
export interface IWorkflowSchedule extends Document {
  _id: Types.ObjectId;
  workflow_id: Types.ObjectId;
  name: string;
  cron: string;
  timezone: string;
  enabled: boolean;
  inputs: Record<string, unknown>;
  starts_at: Date | null;
  ends_at: Date | null;
  /** Stop after this many runs; 0 never stops. */
  max_runs: number;
  run_count: number;
  next_run_at: Date | null;
  last_run_at: Date | null;
  last_run_id: string;
  last_note: string;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

const scheduleSchema = new Schema<IWorkflowSchedule>(
  {
    workflow_id: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, default: '', trim: true, maxlength: 80 },
    cron: { type: String, required: true },
    timezone: { type: String, required: true },
    enabled: { type: Boolean, default: true },
    inputs: { type: Schema.Types.Mixed, default: {} },
    starts_at: { type: Date, default: null },
    ends_at: { type: Date, default: null },
    max_runs: { type: Number, default: 0, min: 0 },
    run_count: { type: Number, default: 0 },
    next_run_at: { type: Date, default: null },
    last_run_at: { type: Date, default: null },
    last_run_id: { type: String, default: '' },
    last_note: { type: String, default: '' },
    created_by: { type: String, default: '' },
  },
  { collection: 'workflow_schedules', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false }
);
scheduleSchema.index({ enabled: 1, next_run_at: 1 });

/** Something a run may not do, or decide, until a person says so. */
export interface IWorkflowApproval extends Document {
  _id: Types.ObjectId;
  run_id: Types.ObjectId;
  workflow_id: Types.ObjectId;
  workflow_name: string;
  node_id: string;
  step_key: string;
  kind: ApprovalKind;
  title: string;
  message: string;
  tool: string;
  risk: string;
  /** Exactly what runs when it is approved. */
  args: unknown;
  options: { key: string; label: string }[];
  choice: string;
  status: ApprovalStatus;
  expires_at: Date;
  decided_by: string;
  decided_at: Date | null;
  note: string;
  created_at: Date;
}

const approvalSchema = new Schema<IWorkflowApproval>(
  {
    run_id: { type: Schema.Types.ObjectId, required: true },
    workflow_id: { type: Schema.Types.ObjectId, required: true, index: true },
    workflow_name: { type: String, default: '' },
    node_id: { type: String, required: true },
    step_key: { type: String, required: true },
    kind: { type: String, enum: APPROVAL_KINDS, required: true },
    title: { type: String, required: true, maxlength: 300 },
    message: { type: String, default: '', maxlength: 4000 },
    tool: { type: String, default: '' },
    risk: { type: String, default: '' },
    args: { type: Schema.Types.Mixed, default: null },
    options: { type: [new Schema({ key: String, label: String }, { _id: false })], default: [] },
    choice: { type: String, default: '' },
    status: { type: String, enum: APPROVAL_STATUSES, default: 'PENDING' },
    expires_at: { type: Date, required: true },
    decided_by: { type: String, default: '' },
    decided_at: { type: Date, default: null },
    note: { type: String, default: '', maxlength: 1000 },
  },
  { collection: 'workflow_approvals', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false }
);
approvalSchema.index({ run_id: 1, step_key: 1 }, { unique: true });
approvalSchema.index({ status: 1, expires_at: 1 });

/** One thing AI chose by itself, why, and what a person later said about it. */
export interface IWorkflowDecision extends Document {
  _id: Types.ObjectId;
  run_id: Types.ObjectId;
  workflow_id: Types.ObjectId;
  workflow_name: string;
  node_id: string;
  step_key: string;
  kind: DecisionKind;
  question: string;
  options: string[];
  choice: string;
  choice_label: string;
  reasoning: string;
  confidence: number | null;
  made_by: DecisionMaker;
  ai_model: string;
  mode: string;
  verdict: DecisionVerdict;
  better_choice: string;
  lesson: string;
  lesson_id: string;
  reviewed_by: string;
  reviewed_at: Date | null;
  created_at: Date;
}

const decisionSchema = new Schema<IWorkflowDecision>(
  {
    run_id: { type: Schema.Types.ObjectId, required: true, index: true },
    workflow_id: { type: Schema.Types.ObjectId, required: true },
    workflow_name: { type: String, default: '' },
    node_id: { type: String, required: true },
    step_key: { type: String, required: true },
    kind: { type: String, enum: DECISION_KINDS, required: true },
    question: { type: String, default: '' },
    options: { type: [String], default: [] },
    choice: { type: String, default: '' },
    choice_label: { type: String, default: '' },
    reasoning: { type: String, default: '' },
    confidence: { type: Number, default: null },
    made_by: { type: String, enum: DECISION_MAKERS, default: 'AI' },
    ai_model: { type: String, default: '' },
    mode: { type: String, default: 'LIVE' },
    verdict: { type: String, enum: DECISION_VERDICTS, default: 'PENDING' },
    better_choice: { type: String, default: '', maxlength: 500 },
    lesson: { type: String, default: '', maxlength: 1000 },
    lesson_id: { type: String, default: '' },
    reviewed_by: { type: String, default: '' },
    reviewed_at: { type: Date, default: null },
  },
  { collection: 'workflow_decisions', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
decisionSchema.index({ workflow_id: 1, created_at: -1 });
decisionSchema.index({ created_at: -1 });

/** What to do next time. Told to every AI decision it applies to. */
export interface IWorkflowLesson extends Document {
  _id: Types.ObjectId;
  /** Empty: every workflow. */
  workflow_id: string;
  node_id: string;
  text: string;
  active: boolean;
  used_count: number;
  decision_id: string;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

const lessonSchema = new Schema<IWorkflowLesson>(
  {
    workflow_id: { type: String, default: '', index: true },
    node_id: { type: String, default: '' },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    active: { type: Boolean, default: true },
    used_count: { type: Number, default: 0 },
    decision_id: { type: String, default: '' },
    created_by: { type: String, default: '' },
  },
  { collection: 'workflow_lessons', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export interface IWorkflowSettings extends Document {
  key: string;
  /** The kill switch: nothing starts and nothing carries on. */
  paused: boolean;
  paused_by: string;
  paused_at: Date | null;
  default_model: string;
  allow_agents: boolean;
  max_parallel_runs: number;
  max_runs_per_day: number;
  approval_hours: number;
  retention_days: number;
  notify_approvals_email: boolean;
  /** Safety, changed only by a person in the console. */
  always_ask_categories: string[];
  blocked_tools: string[];
  updated_by: string;
  updated_at: Date;
}

const settingsSchema = new Schema<IWorkflowSettings>(
  {
    key: { type: String, default: 'default', unique: true },
    paused: { type: Boolean, default: false },
    paused_by: { type: String, default: '' },
    paused_at: { type: Date, default: null },
    default_model: { type: String, default: '' },
    allow_agents: { type: Boolean, default: true },
    max_parallel_runs: { type: Number, default: 4, min: 1, max: 20 },
    max_runs_per_day: { type: Number, default: 500, min: 1, max: 10_000 },
    approval_hours: { type: Number, default: 72, min: 1, max: 720 },
    retention_days: { type: Number, default: 180, min: 7, max: 1095 },
    notify_approvals_email: { type: Boolean, default: true },
    always_ask_categories: { type: [String], default: ['finance', 'loyalty', 'users', 'hr', 'legal', 'tech'] },
    blocked_tools: { type: [String], default: [] },
    updated_by: { type: String, default: '' },
  },
  { collection: 'workflow_settings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const WorkflowScheduleModel: mongoose.Model<IWorkflowSchedule> =
  mongoose.models.WorkflowSchedule ?? mongoose.model<IWorkflowSchedule>('WorkflowSchedule', scheduleSchema);
export const WorkflowApprovalModel: mongoose.Model<IWorkflowApproval> =
  mongoose.models.WorkflowApproval ?? mongoose.model<IWorkflowApproval>('WorkflowApproval', approvalSchema);
export const WorkflowDecisionModel: mongoose.Model<IWorkflowDecision> =
  mongoose.models.WorkflowDecision ?? mongoose.model<IWorkflowDecision>('WorkflowDecision', decisionSchema);
export const WorkflowLessonModel: mongoose.Model<IWorkflowLesson> =
  mongoose.models.WorkflowLesson ?? mongoose.model<IWorkflowLesson>('WorkflowLesson', lessonSchema);
export const WorkflowSettingsModel: mongoose.Model<IWorkflowSettings> =
  mongoose.models.WorkflowSettings ?? mongoose.model<IWorkflowSettings>('WorkflowSettings', settingsSchema);
