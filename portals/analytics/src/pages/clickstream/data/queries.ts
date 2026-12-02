import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  ClickstreamDataTypeInfo,
  ClickstreamDeletionPreview,
  ClickstreamDeletionStarted,
  ClickstreamDeletionStatus,
  ClickstreamResourceUsage,
  ClickstreamRetentionEntry,
  ClickstreamStorage,
  ClickstreamStorageForecast,
  MutationBulkClickstreamDeleteArgs,
  MutationManageClickstreamStorageLimitsArgs,
  MutationUpdateClickstreamRetentionArgs,
  QueryGetClickstreamDeletionStatusArgs,
  QueryPreviewClickstreamDeleteArgs,
} from '@duncit/gql-types';

export const CLICKSTREAM_STORAGE: TypedDocumentNode<{
  getClickstreamStorage: ClickstreamStorage;
  getClickstreamStorageForecast: ClickstreamStorageForecast;
  getClickstreamResourceUsage: ClickstreamResourceUsage;
}> = gql`
  query ClickstreamStorage {
    getClickstreamStorage {
      environment
      total_bytes
      raw_event_bytes
      session_metadata_bytes
      session_replay_bytes
      screen_recording_bytes
      ui_snapshot_bytes
      heatmap_bytes
      error_log_bytes
      performance_bytes
      aggregated_bytes
      index_bytes
      events
      sessions
      files
      quota_bytes
      usage_share
      by_feature { key count bytes }
      recoverable { data_type rows bytes }
    }
    getClickstreamStorageForecast(days: 30) {
      days
      series { date stored received dropped bytes }
      daily_growth_bytes
      weekly_growth_bytes
      monthly_forecast_bytes
      avg_bytes_per_session
      avg_events_per_user
      dropped_events
    }
    getClickstreamResourceUsage {
      cpu_load_pct
      memory_used_pct
      process_rss_mb
      heap_used_mb
      ingestion_per_minute
      processing_queue
      throttle
      throttle_reason
      throttle_since
      last_check_at
    }
  }
`;

export const CLICKSTREAM_DATA_TYPES: TypedDocumentNode<{ listClickstreamDataTypes: ClickstreamDataTypeInfo[] }> = gql`
  query ClickstreamDataTypes {
    listClickstreamDataTypes { key retention description field_level has_files }
  }
`;

export const CLICKSTREAM_DELETE_PREVIEW: TypedDocumentNode<{ previewClickstreamDelete: ClickstreamDeletionPreview }, QueryPreviewClickstreamDeleteArgs> = gql`
  query ClickstreamDeletePreview($input: ClickstreamDeletionInput!) {
    previewClickstreamDelete(input: $input) {
      preview_id
      environment
      scope
      timezone
      as_of
      expires_at
      counts { data_type rows bytes files action }
      total_rows
      total_files
      recoverable_bytes
      skipped
      note
    }
  }
`;

export const CLICKSTREAM_BULK_DELETE: TypedDocumentNode<{ bulkClickstreamDelete: ClickstreamDeletionStarted }, MutationBulkClickstreamDeleteArgs> = gql`
  mutation ClickstreamBulkDelete($preview_id: ID!, $confirm: Boolean!, $reason: String!) {
    bulkClickstreamDelete(preview_id: $preview_id, confirm: $confirm, reason: $reason) { job_id already_started }
  }
`;

export const CLICKSTREAM_DELETION_STATUS: TypedDocumentNode<{ getClickstreamDeletionStatus: ClickstreamDeletionStatus }, QueryGetClickstreamDeletionStatusArgs> = gql`
  query ClickstreamDeletionStatus($job_id: ID!) {
    getClickstreamDeletionStatus(job_id: $job_id) {
      job_id
      status
      total
      processed
      failed
      failures
      current_type
      report { data_type rows files bytes }
      error
      started_at
      finished_at
    }
  }
`;

export const CLICKSTREAM_CANCEL_DELETION: TypedDocumentNode<{ cancelClickstreamDeletion: boolean }, { job_id: string }> = gql`
  mutation ClickstreamCancelDeletion($job_id: ID!) {
    cancelClickstreamDeletion(job_id: $job_id)
  }
`;

export const CLICKSTREAM_RETENTION: TypedDocumentNode<{ getClickstreamRetention: ClickstreamRetentionEntry[] }> = gql`
  query ClickstreamRetention {
    getClickstreamRetention { data_type days default_days }
  }
`;

export const UPDATE_CLICKSTREAM_RETENTION: TypedDocumentNode<{ updateClickstreamRetention: { version: number } }, MutationUpdateClickstreamRetentionArgs> = gql`
  mutation UpdateClickstreamRetention($policies: [ClickstreamRetentionInput!]!, $reason: String!) {
    updateClickstreamRetention(policies: $policies, reason: $reason) { version }
  }
`;

export const MANAGE_CLICKSTREAM_STORAGE_LIMITS: TypedDocumentNode<{ manageClickstreamStorageLimits: { version: number } }, MutationManageClickstreamStorageLimitsArgs> = gql`
  mutation ManageClickstreamStorageLimits($input: ClickstreamQuotasInput!, $reason: String!) {
    manageClickstreamStorageLimits(input: $input, reason: $reason) { version }
  }
`;
