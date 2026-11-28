import { gql } from '@apollo/client';

/**
 * Reel exports: the record every render leaves, whether this tab rendered it
 * or a cloud runner did. A READY one carries the download link of its file on
 * the server.
 */

export type ReelExportStatus = 'QUEUED' | 'RENDERING' | 'UPLOADING' | 'READY' | 'FAILED' | 'CANCELLED';
export type ReelExportEngine = 'BROWSER' | 'CLOUD';

export interface ReelExportRecord {
  id: string;
  project_id: string;
  engine: ReelExportEngine;
  status: ReelExportStatus;
  file_name: string;
  container: string;
  width: number;
  height: number;
  duration_ms: number;
  size_bytes: number;
  progress: number;
  error: string | null;
  requested_by: string;
  run_url: string | null;
  download_url: string | null;
  created_at: string | null;
}

export const REEL_EXPORT_FIELDS = gql`
  fragment ReelExportFields on ReelExport {
    id
    project_id
    engine
    status
    file_name
    container
    width
    height
    duration_ms
    size_bytes
    progress
    error
    requested_by
    run_url
    download_url
    created_at
  }
`;

export const REEL_EXPORTS = gql`
  query MarketingReelExports($project_id: ID!) {
    reelExports(project_id: $project_id) {
      ...ReelExportFields
    }
  }
  ${REEL_EXPORT_FIELDS}
`;

export const START_REEL_EXPORT = gql`
  mutation MarketingStartReelExport($input: ReelExportStartInput!) {
    startReelExport(input: $input) {
      id
    }
  }
`;

export const PREPARE_REEL_EXPORT_UPLOAD = gql`
  mutation MarketingPrepareReelExportUpload($id: ID!, $size_bytes: Float!) {
    prepareReelExportUpload(id: $id, size_bytes: $size_bytes) {
      upload_url
      ticket
    }
  }
`;

export const COMPLETE_REEL_EXPORT = gql`
  mutation MarketingCompleteReelExport($id: ID!) {
    completeReelExport(id: $id) {
      ...ReelExportFields
    }
  }
  ${REEL_EXPORT_FIELDS}
`;

export const FAIL_REEL_EXPORT = gql`
  mutation MarketingFailReelExport($id: ID!, $error: String!) {
    failReelExport(id: $id, error: $error) {
      id
      status
    }
  }
`;

export const REQUEST_REEL_EXPORT = gql`
  mutation MarketingRequestReelExport($project_id: ID!, $input: ReelCloudExportInput) {
    requestReelExport(project_id: $project_id, input: $input) {
      ...ReelExportFields
    }
  }
  ${REEL_EXPORT_FIELDS}
`;

export const CANCEL_REEL_EXPORT = gql`
  mutation MarketingCancelReelExport($id: ID!) {
    cancelReelExport(id: $id) {
      ...ReelExportFields
    }
  }
  ${REEL_EXPORT_FIELDS}
`;

export const DELETE_REEL_EXPORT = gql`
  mutation MarketingDeleteReelExport($id: ID!) {
    deleteReelExport(id: $id)
  }
`;
