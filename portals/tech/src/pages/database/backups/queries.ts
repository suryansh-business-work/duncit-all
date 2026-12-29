import { gql } from '@apollo/client';

/**
 * Selections are written out in full rather than shared through an interpolated
 * `${FIELDS}` constant. scripts/verify-gql-schema.mjs SKIPS any document it
 * cannot read statically, so hoisting fields would quietly take these queries
 * out of the one gate that checks them against the server's schema.
 */
export const DB_BACKUPS_TABLE = gql`
  query DbBackupsTable($query: TableQueryInput) {
    dbBackupsTable(query: $query) {
      rows {
        id
        status
        trigger
        database
        fileName
        hasFile
        sizeBytes
        rawBytes
        documentsTotal
        collectionsTotal
        currentCollection
        error
        startedBy
        startedAt
        archiveTakenAt
        finishedAt
      }
      total
      page
      page_size
    }
  }
`;

export const DB_BACKUP_SETTINGS = gql`
  query DbBackupSettings {
    dbBackupSettings {
      liveDatabase
      uploadMaxBytes
      enabled
      frequency
      timeOfDay
      weekday
      keepLast
      lastRunAt
      nextRunAt
    }
  }
`;

/** The archive directory on this server and its newest downloadable backup. */
export const DB_BACKUP_STORE = gql`
  query DbBackupStore {
    dbBackupStore {
      directory
      archives
      archiveBytes
      newestArchiveAt
      fsFreeBytes
      fsTotalBytes
      latest {
        id
        status
        trigger
        database
        fileName
        hasFile
        sizeBytes
        rawBytes
        documentsTotal
        collectionsTotal
        currentCollection
        error
        startedBy
        startedAt
        archiveTakenAt
        finishedAt
      }
    }
  }
`;

export const DB_RESTORE_JOB = gql`
  query DbRestoreJob($id: ID) {
    dbRestoreJob(id: $id) {
      id
      status
      backupId
      backupFile
      backupTakenAt
      collectionsTotal
      currentCollection
      documentsRestored
      skipped
      error
      startedBy
      startedAt
      finishedAt
    }
  }
`;

export const RUN_DB_BACKUP = gql`
  mutation RunDbBackup {
    runDbBackup {
      id
      status
    }
  }
`;

export const DB_BACKUP_UPLOAD_AUTH = gql`
  mutation DbBackupUploadAuth($fileName: String!) {
    dbBackupUploadAuth(fileName: $fileName) {
      uploadUrl
      ticket
      backupId
    }
  }
`;

export const COMPLETE_DB_BACKUP_UPLOAD = gql`
  mutation CompleteDbBackupUpload($id: ID!) {
    completeDbBackupUpload(id: $id) {
      id
      status
    }
  }
`;

export const SAVE_DB_BACKUP_SETTINGS = gql`
  mutation SaveDbBackupSettings($input: DbBackupSettingsInput!) {
    saveDbBackupSettings(input: $input) {
      enabled
      frequency
      timeOfDay
      weekday
      keepLast
      lastRunAt
      nextRunAt
    }
  }
`;

export const DELETE_DB_BACKUP = gql`
  mutation DeleteDbBackup($id: ID!) {
    deleteDbBackup(id: $id) {
      id
      hasFile
    }
  }
`;

export const REQUEST_DB_BACKUP_DOWNLOAD = gql`
  mutation RequestDbBackupDownload($id: ID!) {
    requestDbBackupDownload(id: $id) {
      url
      fileName
      expiresInSeconds
    }
  }
`;

export const RESTORE_DB_BACKUP = gql`
  mutation RestoreDbBackup($id: ID!) {
    restoreDbBackup(id: $id) {
      id
      status
    }
  }
`;

export type BackupStatus = 'RUNNING' | 'SUCCEEDED' | 'FAILED';
export type BackupTrigger = 'SCHEDULED' | 'MANUAL' | 'UPLOADED';

export interface BackupRow {
  id: string;
  status: BackupStatus;
  trigger: BackupTrigger;
  database: string;
  fileName: string | null;
  hasFile: boolean;
  sizeBytes: number;
  rawBytes: number;
  documentsTotal: number;
  collectionsTotal: number;
  currentCollection: string | null;
  error: string | null;
  startedBy: string | null;
  startedAt: string | null;
  /** When the archive was taken — set only on one that was uploaded. */
  archiveTakenAt: string | null;
  finishedAt: string | null;
}

export interface BackupUploadPass {
  uploadUrl: string;
  ticket: string;
  backupId: string;
}

export interface BackupSettings {
  /** The database a restore REPLACES, which an uploaded archive is rarely from. */
  liveDatabase: string;
  uploadMaxBytes: number;
  enabled: boolean;
  frequency: 'DAILY' | 'WEEKLY';
  timeOfDay: string;
  weekday: number;
  keepLast: number;
  lastRunAt: string | null;
  nextRunAt: string | null;
}

/** What the schedule itself is, the same for MongoDB and PostgreSQL. */
export type BackupSchedule = Omit<BackupSettings, 'liveDatabase' | 'uploadMaxBytes'>;

/** Where the archives live on this server; `latest` is the one to download. */
export interface BackupStore {
  directory: string;
  archives: number;
  archiveBytes: number;
  newestArchiveAt: string | null;
  fsFreeBytes: number;
  fsTotalBytes: number;
  latest: BackupRow | null;
}

export interface RestoreJob {
  id: string;
  status: BackupStatus;
  backupId: string;
  backupFile: string;
  backupTakenAt: string | null;
  collectionsTotal: number;
  currentCollection: string | null;
  documentsRestored: number;
  skipped: string[];
  error: string | null;
  startedBy: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

export const getRowId = (row: BackupRow) => row.id;

/** A backup or restore still moving, so the page keeps polling. */
export const isRunning = (job?: { status: BackupStatus } | null) => job?.status === 'RUNNING';

/**
 * When the DATA in an archive is from — not when its row was created.
 *
 * For a backup this server took they are the same instant. For an uploaded one
 * they are not, and the difference is the whole point: the row is from the day
 * someone sent the file in, the data can be months older.
 */
export const takenAt = (row: BackupRow) => row.archiveTakenAt ?? row.startedAt;

/**
 * How much smaller the archive is than the data it holds, e.g. "4.2×".
 * Only meaningful once both numbers are in, which is when the walk finishes.
 */
export function compressionLabel(row: BackupRow): string {
  if (!row.rawBytes || !row.sizeBytes) return '—';
  return `${(row.rawBytes / row.sizeBytes).toFixed(1)}×`;
}
