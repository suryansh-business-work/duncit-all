import {
  BackgroundJobModel,
  type BackgroundJobKind,
  type BackgroundJobStatus,
} from '@modules/platform/backgroundJob/backgroundJob.model';
import { DataCloneJobModel, type DataCloneStatus } from '@modules/platform/dataClone/dataClone.model';
import {
  DbBackupModel,
  DbRestoreModel,
  type DbBackupStatus,
  type DbBackupTrigger,
} from '@modules/platform/dbBackup/dbBackup.model';
import { inRange } from './window';

/**
 * What the Background Jobs analytics page reads: the long jobs people start
 * from a console, the database backups and restores, and the copies of
 * production into staging.
 */

/* ---------------------------------- jobs --------------------------------- */

/** Jobs on record that share a kind, an outcome and the person who started them. */
export interface JobGroup {
  _id: { kind: BackgroundJobKind; status: BackgroundJobStatus; actor: string };
  jobs: number;
  /** Rows the jobs handled, summed. */
  rows: number;
  /** Time from start to finish, summed, in milliseconds. A running job adds nothing. */
  run_ms: number;
}

/**
 * Every job on record. A finished job is removed after a week, so this is the
 * last seven days and whatever still runs: never a period, and nothing to
 * compare it with.
 */
export const loadJobs = () =>
  BackgroundJobModel.aggregate<JobGroup>([
    {
      $group: {
        _id: { kind: '$kind', status: '$status', actor: '$actor.id' },
        jobs: { $sum: 1 },
        rows: { $sum: '$succeeded' },
        run_ms: { $sum: { $subtract: ['$finished_at', '$created_at'] } },
      },
    },
  ]);

/* --------------------------- backups and copies -------------------------- */

export interface BackupRow {
  status: DbBackupStatus;
  trigger: DbBackupTrigger;
  size_bytes: number;
  started_at: Date;
  finished_at: Date | null;
}

/** Backup rows started in a period, without their per-collection lists. The row outlives its file. */
export const loadBackups = (from: Date, to: Date) =>
  DbBackupModel.find({ started_at: inRange(from, to) })
    .select('status trigger size_bytes started_at finished_at')
    .lean<BackupRow[]>();

/** The newest backup this server took that can be restored. An archive sent in from elsewhere is not one. */
export const latestBackup = () =>
  DbBackupModel.findOne({ status: 'SUCCEEDED', trigger: { $ne: 'UPLOADED' } })
    .sort({ started_at: -1 })
    .select('status trigger size_bytes started_at finished_at')
    .lean<BackupRow | null>();

export interface CopyRow {
  status: DataCloneStatus;
  started_at: Date;
}

/** Production to staging copies started in a period. */
export const loadClones = (from: Date, to: Date) =>
  DataCloneJobModel.find({ started_at: inRange(from, to) })
    .select('status started_at')
    .lean<CopyRow[]>();

export interface RestoreRow {
  started_at: Date;
}

export const loadRestores = (from: Date, to: Date) =>
  DbRestoreModel.find({ started_at: inRange(from, to) })
    .select('started_at')
    .lean<RestoreRow[]>();
