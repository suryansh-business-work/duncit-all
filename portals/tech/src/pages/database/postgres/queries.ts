import { gql } from '@apollo/client';
import type { BackupSchedule } from '../backups/queries';

export const POSTGRES_STORAGE = gql`
  query PostgresStorage {
    postgresStorage {
      available
      database
      version
      databaseBytes
      backupsBytes
      copiesBytes
      diskFreeBytes
      diskTotalBytes
    }
  }
`;

/** The schedule, and the backup or copy that is being made. */
export const POSTGRES_BACKUP_STATE = gql`
  query PostgresBackupState {
    postgresBackupSettings {
      enabled
      frequency
      timeOfDay
      weekday
      keepLast
      lastRunAt
      nextRunAt
    }
    postgresJob {
      id
      kind
      target
      status
      error
      startedAt
      finishedAt
    }
  }
`;

export const POSTGRES_BACKUPS = gql`
  query PostgresBackups($query: TableQueryInput) {
    postgresBackups(query: $query) {
      rows {
        name
        trigger
        sizeBytes
        takenAt
      }
      total
      page
      page_size
    }
  }
`;

export const POSTGRES_COPIES = gql`
  query PostgresCopies($query: TableQueryInput) {
    postgresCopies(query: $query) {
      rows {
        name
        sizeBytes
        madeFrom
      }
      total
      page
      page_size
    }
  }
`;

export const POSTGRES_TABLE_SIZES = gql`
  query PostgresTableSizes($query: TableQueryInput) {
    postgresTableSizes(query: $query) {
      rows {
        name
        sizeBytes
        records
      }
      total
      page
      page_size
    }
  }
`;

export const RUN_POSTGRES_BACKUP = gql`
  mutation RunPostgresBackup {
    runPostgresBackup {
      id
      status
    }
  }
`;

export const SAVE_POSTGRES_BACKUP_SETTINGS = gql`
  mutation SavePostgresBackupSettings($input: PostgresBackupSettingsInput!) {
    savePostgresBackupSettings(input: $input) {
      enabled
      nextRunAt
    }
  }
`;

export const DELETE_POSTGRES_BACKUP = gql`
  mutation DeletePostgresBackup($name: String!) {
    deletePostgresBackup(name: $name) {
      name
    }
  }
`;

export const REQUEST_POSTGRES_BACKUP_DOWNLOAD = gql`
  mutation RequestPostgresBackupDownload($name: String!) {
    requestPostgresBackupDownload(name: $name) {
      url
    }
  }
`;

export const CLONE_POSTGRES_DATABASE = gql`
  mutation ClonePostgresDatabase($input: PostgresCloneInput!) {
    clonePostgresDatabase(input: $input) {
      id
      status
    }
  }
`;

export const DELETE_POSTGRES_COPY = gql`
  mutation DeletePostgresCopy($name: String!) {
    deletePostgresCopy(name: $name) {
      name
    }
  }
`;

export interface PostgresStorage {
  available: boolean;
  database: string | null;
  version: string | null;
  databaseBytes: number;
  backupsBytes: number;
  copiesBytes: number;
  diskFreeBytes: number;
  diskTotalBytes: number;
}

export interface PostgresJob {
  id: string;
  kind: 'BACKUP' | 'CLONE';
  target: string;
  status: 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface PostgresBackupState {
  postgresBackupSettings: BackupSchedule;
  postgresJob: PostgresJob | null;
}

export interface PostgresBackup {
  name: string;
  trigger: 'SCHEDULED' | 'MANUAL';
  sizeBytes: number;
  takenAt: string;
}

export interface PostgresCopy {
  name: string;
  sizeBytes: number;
  madeFrom: string | null;
}

export interface PostgresTableSize {
  name: string;
  sizeBytes: number;
  records: number;
}

/** Every row here is known by its name. */
export const nameOf = (row: { name: string }): string => row.name;
