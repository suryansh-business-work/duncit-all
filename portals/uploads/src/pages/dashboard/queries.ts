import { gql } from '@apollo/client';
import type {
  MediaActor,
  UploadsBackfillResult,
  UploadsBucket,
  UploadsDayPoint,
  UploadsDiskUsage,
  UploadsScanStats,
} from '@duncit/gql-types';

/** The dashboard's one request: the window's totals, splits, days, uploaders, disk and AI audit counts. */
export const UPLOADS_DASHBOARD = gql`
  fragment UploadsDashboardBucket on UploadsBucket {
    key
    files
    bytes
  }

  query UploadsDashboard($days: Int) {
    uploadsDashboard(days: $days) {
      total_files
      total_bytes
      deleted_files
      by_store {
        ...UploadsDashboardBucket
      }
      by_kind {
        ...UploadsDashboardBucket
      }
      by_surface {
        ...UploadsDashboardBucket
      }
      by_source {
        ...UploadsDashboardBucket
      }
      by_day {
        date
        uploads
        deletes
        bytes
      }
      top_uploaders {
        user {
          id
          name
        }
        files
        bytes
      }
      disk {
        total_bytes
        free_bytes
        used_by_media_bytes
        reserve_bytes
      }
      scan {
        pending
        low
        medium
        high
        not_scanned
      }
    }
  }
`;

/** SUPER_ADMIN: record every ImageKit file not recorded yet (idempotent by file_id). */
export const BACKFILL_UPLOADED_FILES = gql`
  mutation BackfillUploadedFiles {
    backfillUploadedFiles {
      scanned
      added
    }
  }
`;

export type DashboardBucket = Pick<UploadsBucket, 'key' | 'files' | 'bytes'>;
export type DashboardDay = Pick<UploadsDayPoint, 'date' | 'uploads' | 'deletes' | 'bytes'>;
export type DashboardDisk = Pick<UploadsDiskUsage, 'total_bytes' | 'free_bytes' | 'used_by_media_bytes' | 'reserve_bytes'>;
export type DashboardScan = Pick<UploadsScanStats, 'pending' | 'low' | 'medium' | 'high' | 'not_scanned'>;

export interface DashboardUploader {
  user: Pick<MediaActor, 'id' | 'name'>;
  files: number;
  bytes: number;
}

export interface UploadsDashboardView {
  total_files: number;
  total_bytes: number;
  deleted_files: number;
  by_store: DashboardBucket[];
  by_kind: DashboardBucket[];
  by_surface: DashboardBucket[];
  by_source: DashboardBucket[];
  by_day: DashboardDay[];
  top_uploaders: DashboardUploader[];
  disk: DashboardDisk;
  scan: DashboardScan;
}

export interface DashboardData {
  uploadsDashboard: UploadsDashboardView;
}

export interface DashboardVars {
  days: number;
}

export interface BackfillData {
  backfillUploadedFiles: Pick<UploadsBackfillResult, 'scanned' | 'added'>;
}
