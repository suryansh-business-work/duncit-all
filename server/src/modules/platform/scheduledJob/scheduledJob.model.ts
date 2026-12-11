import { Schema, model, type Document } from 'mongoose';

/** How many runs each job keeps in `recent`, newest last. */
export const RECENT_RUNS = 20;
/** A failed run's message is cut to this many characters. */
export const ERROR_MAX_CHARS = 500;
const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;

export interface ScheduledJobRunEntry {
  started_at: Date;
  duration_ms: number;
  ok: boolean;
  error: string | null;
}

/**
 * One scheduled background job (a startClusterJob loop) and how its runs went:
 * one document per component + operation, updated after every run on the
 * scheduler leader. Read by the scheduledJobs query and the MCP tool
 * tech_scheduled_jobs.
 */
export interface IScheduledJobRun extends Document {
  component: string;
  operation: string;
  interval_ms: number;
  runs: number;
  failures: number;
  consecutive_failures: number;
  last_started_at: Date;
  last_finished_at: Date;
  last_duration_ms: number;
  last_ok: boolean;
  last_ok_at: Date | null;
  last_failed_at: Date | null;
  last_error: string | null;
  recent: ScheduledJobRunEntry[];
}

const runSchema = new Schema<ScheduledJobRunEntry>(
  {
    started_at: { type: Date, required: true },
    duration_ms: { type: Number, required: true },
    ok: { type: Boolean, required: true },
    error: { type: String, default: null },
  },
  { _id: false }
);

const schema = new Schema<IScheduledJobRun>(
  {
    component: { type: String, required: true, trim: true },
    operation: { type: String, required: true, trim: true },
    interval_ms: { type: Number, required: true },
    runs: { type: Number, default: 0 },
    failures: { type: Number, default: 0 },
    consecutive_failures: { type: Number, default: 0 },
    last_started_at: { type: Date, required: true },
    last_finished_at: { type: Date, required: true },
    last_duration_ms: { type: Number, required: true },
    last_ok: { type: Boolean, required: true },
    last_ok_at: { type: Date, default: null },
    last_failed_at: { type: Date, default: null },
    last_error: { type: String, default: null },
    recent: { type: [runSchema], default: [] },
  },
  { timestamps: false, collection: 'scheduled_job_runs' }
);

schema.index({ component: 1, operation: 1 }, { unique: true });
// A job taken out of the code stops writing: its row goes 30 days after its last run.
schema.index({ last_finished_at: 1 }, { expireAfterSeconds: THIRTY_DAYS_SECONDS });

export const ScheduledJobRunModel = model<IScheduledJobRun>('ScheduledJobRun', schema);
