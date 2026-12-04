import { Schema, model, type Document } from 'mongoose';

/**
 * The clickstream's scheduled jobs (spec §16): how each one is scheduled and
 * limited, and every run it made. They run on the platform's one scheduler —
 * the leader-elected cluster tick (utils/clusterJob.ts + schedulerLeader) —
 * so there is no second scheduler: this only adds what that tick lacked, a
 * schedule per job, run history, a lock per job, retries and run-now.
 */

export const SCHEDULE_KINDS = ['EVERY_MINUTES', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY', 'CRON'] as const;
export type ScheduleKind = (typeof SCHEDULE_KINDS)[number];

export interface JobSchedule {
  kind: ScheduleKind;
  every_minutes: number;
  /** HOURLY: the minute past the hour. */
  minute: number;
  /** DAILY, WEEKLY, MONTHLY: HH:mm in the job's time zone. */
  time_of_day: string;
  /** WEEKLY: 0 = Sunday. */
  weekday: number;
  /** MONTHLY: 1–28. */
  day_of_month: number;
  cron: string;
}

export interface IJobConfig extends Document {
  key: string;
  environment: string;
  enabled: boolean;
  paused: boolean;
  schedule: JobSchedule;
  timezone: string;
  /** HH:mm–HH:mm in the time zone: a run that falls outside waits for the window. Empty = any time. */
  window_start: string;
  window_end: string;
  max_duration_minutes: number;
  batch_size: number;
  retry_count: number;
  retry_interval_minutes: number;
  /** Runs at most one at a time; kept for the console, always 1. */
  concurrency: number;
  /** Skips a run while the host's CPU load is above this percentage. */
  max_cpu_pct: number;
  next_run_at: Date | null;
  last_run_at: Date | null;
  /** The lease that stops two processes running the same job. */
  running_until: Date | null;
  running_run_id: string;
  /** Retries owed for the last failed run. */
  pending_retries: number;
  updated_by_id: string;
  updated_at: Date;
}

const configSchema = new Schema<IJobConfig>(
  {
    key: { type: String, required: true },
    environment: { type: String, required: true },
    enabled: { type: Boolean, default: true },
    paused: { type: Boolean, default: false },
    schedule: {
      kind: { type: String, enum: SCHEDULE_KINDS, default: 'DAILY' },
      every_minutes: { type: Number, default: 60 },
      minute: { type: Number, default: 0 },
      time_of_day: { type: String, default: '03:00' },
      weekday: { type: Number, default: 0 },
      day_of_month: { type: Number, default: 1 },
      cron: { type: String, default: '' },
    },
    timezone: { type: String, default: 'Asia/Kolkata' },
    window_start: { type: String, default: '' },
    window_end: { type: String, default: '' },
    max_duration_minutes: { type: Number, default: 30 },
    batch_size: { type: Number, default: 5_000 },
    retry_count: { type: Number, default: 2 },
    retry_interval_minutes: { type: Number, default: 15 },
    concurrency: { type: Number, default: 1 },
    max_cpu_pct: { type: Number, default: 85 },
    next_run_at: { type: Date, default: null },
    last_run_at: { type: Date, default: null },
    running_until: { type: Date, default: null },
    running_run_id: { type: String, default: '' },
    pending_retries: { type: Number, default: 0 },
    updated_by_id: { type: String, default: '' },
  },
  { collection: 'clickstream_job_configs', timestamps: { createdAt: false, updatedAt: 'updated_at' } }
);

configSchema.index({ environment: 1, key: 1 }, { unique: true });

export const JobConfigModel = model<IJobConfig>('ClickstreamJobConfig', configSchema);

export const RUN_STATUSES = ['RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED', 'CANCELLED'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export interface IJobRun extends Document {
  job_key: string;
  environment: string;
  status: RunStatus;
  trigger: 'SCHEDULE' | 'MANUAL' | 'RETRY';
  dry_run: boolean;
  attempt: number;
  started_at: Date;
  completed_at: Date | null;
  duration_ms: number;
  processed: number;
  deleted: number;
  failed: number;
  bytes_recovered: number;
  error: string;
  /** What the run did, per data type or per step — no event content. */
  details: Record<string, unknown>;
  started_by_id: string;
  cancel_requested: boolean;
}

const HALF_YEAR_SECONDS = 183 * 24 * 60 * 60;

const runSchema = new Schema<IJobRun>(
  {
    job_key: { type: String, required: true },
    environment: { type: String, required: true },
    status: { type: String, enum: RUN_STATUSES, default: 'RUNNING' },
    trigger: { type: String, enum: ['SCHEDULE', 'MANUAL', 'RETRY'], default: 'SCHEDULE' },
    dry_run: { type: Boolean, default: false },
    attempt: { type: Number, default: 1 },
    started_at: { type: Date, required: true },
    completed_at: { type: Date, default: null },
    duration_ms: { type: Number, default: 0 },
    processed: { type: Number, default: 0 },
    deleted: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    bytes_recovered: { type: Number, default: 0 },
    error: { type: String, default: '', maxlength: 2_000 },
    details: { type: Schema.Types.Mixed, default: {} },
    started_by_id: { type: String, default: '' },
    cancel_requested: { type: Boolean, default: false },
  },
  { collection: 'clickstream_job_runs', versionKey: false, minimize: false }
);

runSchema.index({ job_key: 1, started_at: -1 });
runSchema.index({ status: 1, started_at: -1 });
runSchema.index({ started_at: 1 }, { expireAfterSeconds: HALF_YEAR_SECONDS });

export const JobRunModel = model<IJobRun>('ClickstreamJobRun', runSchema);
