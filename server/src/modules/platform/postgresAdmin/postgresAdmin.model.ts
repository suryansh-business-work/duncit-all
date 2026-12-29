import { Schema, model } from 'mongoose';

/**
 * One backup or one copy being made. It runs in the background, so what became of
 * it is written down for whoever looks later. The backups themselves are listed
 * from their folder, and the copies from PostgreSQL: a row here is only the work.
 */
const postgresJobSchema = new Schema(
  {
    kind: { type: String, enum: ['BACKUP', 'CLONE'], required: true },
    /** The file or the copy that is being made. */
    target: { type: String, required: true },
    /** The backup a copy is made from; null for the live database. */
    source: { type: String, default: null },
    status: { type: String, enum: ['RUNNING', 'SUCCEEDED', 'FAILED'], default: 'RUNNING' },
    error: { type: String, default: null },
    /** Null for the schedule. */
    started_by: { type: String, default: null },
    started_at: { type: Date, required: true },
    finished_at: { type: Date, default: null },
    /** Moves while the work goes on. One that stopped moving was cut off by a restart. */
    heartbeat_at: { type: Date, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
postgresJobSchema.index({ started_at: -1 });
// One at a time, whoever asks: both read the whole database.
postgresJobSchema.index({ status: 1 }, { unique: true, partialFilterExpression: { status: 'RUNNING' } });

export interface PostgresJobDoc {
  _id: unknown;
  kind: 'BACKUP' | 'CLONE';
  target: string;
  source: string | null;
  status: 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  error: string | null;
  started_by: string | null;
  started_at: Date;
  finished_at: Date | null;
  heartbeat_at: Date;
}

export const PostgresJobModel = model('PostgresJob', postgresJobSchema);

const postgresBackupSettingsSchema = new Schema(
  {
    key: { type: String, default: 'postgres-backup', unique: true },
    enabled: { type: Boolean, required: true },
    frequency: { type: String, enum: ['DAILY', 'WEEKLY'], required: true },
    /** 24 hours, `HH:mm`, on the platform's clock. */
    time_of_day: { type: String, required: true },
    /** 0 = Sunday. Only read when it runs weekly. */
    weekday: { type: Number, required: true, min: 0, max: 6 },
    /** How many scheduled backups to keep. One taken by hand is never deleted by the schedule. */
    keep_last: { type: Number, required: true, min: 1, max: 90 },
    last_run_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export interface PostgresBackupSettingsDoc {
  enabled: boolean;
  frequency: string;
  time_of_day: string;
  weekday: number;
  keep_last: number;
  last_run_at: Date | null;
}

export const PostgresBackupSettingsModel = model('PostgresBackupSettings', postgresBackupSettingsSchema);
