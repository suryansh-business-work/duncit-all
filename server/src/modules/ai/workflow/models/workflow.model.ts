import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { WorkflowEdge, WorkflowInput, WorkflowNode } from '../graph/graph.types';
import { INPUT_TYPES } from '../graph/graph.types';
import {
  APPROVAL_MODES,
  CONCURRENCY_MODES,
  IMPROVEMENT_STATUSES,
  WORKFLOW_LIMITS,
  WORKFLOW_SOURCES,
  WORKFLOW_STATUSES,
  type ApprovalMode,
  type ConcurrencyMode,
  type ImprovementStatus,
  type WorkflowSource,
  type WorkflowStatus,
} from '../workflow.constants';

/** A person's word that one step may change data without asking each time. Void once its tool changes. */
export interface TrustedStep {
  node_id: string;
  tool: string;
  by: string;
  at: Date;
}

export interface IWorkflow extends Document {
  _id: Types.ObjectId;
  name: string;
  description: string;
  tags: string[];
  status: WorkflowStatus;
  source: WorkflowSource;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  inputs: WorkflowInput[];
  version: number;
  /** Whose permissions its runs have. */
  owner_id: string;
  approval_mode: ApprovalMode;
  concurrency: ConcurrencyMode;
  /** Minutes of work after which a run is stopped. */
  max_minutes: number;
  notify_on_failure: boolean;
  trusted_steps: TrustedStep[];
  run_count: number;
  success_count: number;
  failure_count: number;
  empty_count: number;
  total_ms: number;
  rating_sum: number;
  rating_count: number;
  last_run_at: Date | null;
  last_status: string;
  deleted_at: Date | null;
  created_by: string;
  updated_by: string;
  created_at: Date;
  updated_at: Date;
}

const nodeSchema = new Schema<WorkflowNode>(
  {
    id: { type: String, required: true },
    kind: { type: String, required: true },
    title: { type: String, default: '', maxlength: 120 },
    notes: { type: String, default: '', maxlength: 2000 },
    config: { type: Schema.Types.Mixed, default: {} },
    x: { type: Number, default: 0 },
    y: { type: Number, default: 0 },
  },
  { _id: false, minimize: false }
);

const edgeSchema = new Schema<WorkflowEdge>(
  {
    id: { type: String, required: true },
    source: { type: String, required: true },
    source_handle: { type: String, default: 'next' },
    target: { type: String, required: true },
  },
  { _id: false }
);

const inputSchema = new Schema<WorkflowInput>(
  {
    key: { type: String, required: true },
    label: { type: String, default: '' },
    type: { type: String, enum: INPUT_TYPES, default: 'TEXT' },
    required: { type: Boolean, default: false },
    default_value: { type: String, default: '' },
    help: { type: String, default: '' },
    options: { type: [String], default: [] },
  },
  { _id: false }
);

const trustedSchema = new Schema<TrustedStep>(
  { node_id: { type: String, required: true }, tool: { type: String, default: '' }, by: { type: String, required: true }, at: { type: Date, default: Date.now } },
  { _id: false }
);

const graphFields = { nodes: { type: [nodeSchema], default: [] }, edges: { type: [edgeSchema], default: [] }, inputs: { type: [inputSchema], default: [] } };

const workflowSchema = new Schema<IWorkflow>(
  {
    name: { type: String, required: true, trim: true, maxlength: WORKFLOW_LIMITS.nameMax },
    description: { type: String, default: '', trim: true, maxlength: WORKFLOW_LIMITS.descriptionMax },
    tags: { type: [String], default: [] },
    status: { type: String, enum: WORKFLOW_STATUSES, default: 'DRAFT', index: true },
    source: { type: String, enum: WORKFLOW_SOURCES, default: 'PORTAL' },
    ...graphFields,
    version: { type: Number, default: 1 },
    owner_id: { type: String, required: true, index: true },
    approval_mode: { type: String, enum: APPROVAL_MODES, default: 'RISKY' },
    concurrency: { type: String, enum: CONCURRENCY_MODES, default: 'SKIP' },
    max_minutes: { type: Number, default: 30, min: 1, max: WORKFLOW_LIMITS.maxRunMinutes },
    notify_on_failure: { type: Boolean, default: true },
    trusted_steps: { type: [trustedSchema], default: [] },
    run_count: { type: Number, default: 0 },
    success_count: { type: Number, default: 0 },
    failure_count: { type: Number, default: 0 },
    empty_count: { type: Number, default: 0 },
    total_ms: { type: Number, default: 0 },
    rating_sum: { type: Number, default: 0 },
    rating_count: { type: Number, default: 0 },
    last_run_at: { type: Date, default: null },
    last_status: { type: String, default: '' },
    deleted_at: { type: Date, default: null },
    created_by: { type: String, default: '' },
    updated_by: { type: String, default: '' },
  },
  { collection: 'workflows', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false }
);
workflowSchema.index({ deleted_at: 1, updated_at: -1 });

/** What a workflow looked like after each save, so any of them can come back. */
export interface IWorkflowVersion extends Document {
  _id: Types.ObjectId;
  workflow_id: Types.ObjectId;
  version: number;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  inputs: WorkflowInput[];
  note: string;
  created_by: string;
  created_at: Date;
}

const versionSchema = new Schema<IWorkflowVersion>(
  {
    workflow_id: { type: Schema.Types.ObjectId, required: true },
    version: { type: Number, required: true },
    ...graphFields,
    note: { type: String, default: '', maxlength: 300 },
    created_by: { type: String, default: '' },
  },
  { collection: 'workflow_versions', timestamps: { createdAt: 'created_at', updatedAt: false }, minimize: false }
);
versionSchema.index({ workflow_id: 1, version: -1 }, { unique: true });

export interface IWorkflowRating extends Document {
  _id: Types.ObjectId;
  workflow_id: Types.ObjectId;
  run_id: string;
  user_id: string;
  stars: number;
  comment: string;
  created_at: Date;
}

const ratingSchema = new Schema<IWorkflowRating>(
  {
    workflow_id: { type: Schema.Types.ObjectId, required: true },
    run_id: { type: String, default: '' },
    user_id: { type: String, required: true },
    stars: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', maxlength: 1000 },
  },
  { collection: 'workflow_ratings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
// One rating per person per run (and one for the workflow as a whole, run_id '').
ratingSchema.index({ workflow_id: 1, user_id: 1, run_id: 1 }, { unique: true });

/** What AI suggests changing, from how the workflow really ran. */
export interface IWorkflowImprovement extends Document {
  _id: Types.ObjectId;
  workflow_id: Types.ObjectId;
  title: string;
  detail: string;
  impact: string;
  node_ids: string[];
  status: ImprovementStatus;
  decided_by: string;
  created_at: Date;
}

const improvementSchema = new Schema<IWorkflowImprovement>(
  {
    workflow_id: { type: Schema.Types.ObjectId, required: true, index: true },
    title: { type: String, required: true, maxlength: 160 },
    detail: { type: String, default: '', maxlength: 2000 },
    impact: { type: String, default: 'MEDIUM' },
    node_ids: { type: [String], default: [] },
    status: { type: String, enum: IMPROVEMENT_STATUSES, default: 'NEW' },
    decided_by: { type: String, default: '' },
  },
  { collection: 'workflow_improvements', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const WorkflowModel: mongoose.Model<IWorkflow> = mongoose.models.Workflow ?? mongoose.model<IWorkflow>('Workflow', workflowSchema);
export const WorkflowVersionModel: mongoose.Model<IWorkflowVersion> =
  mongoose.models.WorkflowVersion ?? mongoose.model<IWorkflowVersion>('WorkflowVersion', versionSchema);
export const WorkflowRatingModel: mongoose.Model<IWorkflowRating> =
  mongoose.models.WorkflowRating ?? mongoose.model<IWorkflowRating>('WorkflowRating', ratingSchema);
export const WorkflowImprovementModel: mongoose.Model<IWorkflowImprovement> =
  mongoose.models.WorkflowImprovement ?? mongoose.model<IWorkflowImprovement>('WorkflowImprovement', improvementSchema);
