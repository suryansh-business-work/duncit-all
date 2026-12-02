import { Schema, model, type Document } from 'mongoose';

/**
 * The deployment ledger: one row per deploy-workflow run per environment,
 * written by the workflow itself (POST /runtime-health/deployments) as the run
 * starts, passes its smoke checks, fails or is rolled back.
 *
 * Keyed by (environment, run_id) so a re-run or a retried report updates the
 * same row instead of adding one.
 */

export const DEPLOYMENT_STATUSES = ['STARTED', 'HEALTHY', 'FAILED', 'ROLLED_BACK'] as const;
export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];

export interface IRuntimeDeployment extends Document {
  environment: string;
  release: string;
  run_id: string;
  run_url?: string;
  services: string[];
  status: DeploymentStatus;
  smoke_passed?: boolean | null;
  smoke_summary?: string | null;
  rolled_back: boolean;
  started_at: Date;
  finished_at?: Date | null;
  notes?: string | null;
  created_at: Date;
  updated_at: Date;
}

const runtimeDeploymentSchema = new Schema<IRuntimeDeployment>(
  {
    environment: { type: String, required: true },
    release: { type: String, required: true },
    run_id: { type: String, required: true },
    run_url: { type: String },
    services: { type: [String], default: [] },
    status: { type: String, enum: DEPLOYMENT_STATUSES, required: true },
    smoke_passed: { type: Boolean, default: null },
    smoke_summary: { type: String, default: null },
    rolled_back: { type: Boolean, default: false },
    started_at: { type: Date, required: true },
    finished_at: { type: Date, default: null },
    notes: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
);

// "The latest deploys here" — the Tech portal list and the promotion gate.
runtimeDeploymentSchema.index({ environment: 1, started_at: -1 });
// One row per workflow run; what makes a repeated report an update.
runtimeDeploymentSchema.index({ environment: 1, run_id: 1 }, { unique: true });

export const RuntimeDeploymentModel = model<IRuntimeDeployment>('RuntimeDeployment', runtimeDeploymentSchema);
