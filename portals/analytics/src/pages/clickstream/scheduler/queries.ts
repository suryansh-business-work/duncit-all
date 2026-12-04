import { gql, type TypedDocumentNode } from '@apollo/client';
import type { ClickstreamJob, ClickstreamJobRun, MutationManageClickstreamSchedulerArgs, MutationRunClickstreamJobArgs } from '@duncit/gql-types';

export type { ClickstreamAuditEntry, ClickstreamJob, ClickstreamJobRun } from '@duncit/gql-types';

const JOB_FIELDS = `
  key
  label
  description
  feature
  enabled
  paused
  schedule { kind every_minutes minute time_of_day weekday day_of_month cron }
  timezone
  window_start
  window_end
  max_duration_minutes
  batch_size
  retry_count
  retry_interval_minutes
  concurrency
  max_cpu_pct
  running
  next_run_at
  last_run_at
  last_status
  last_error
  upcoming
`;

const RUN_FIELDS = 'id job_key status trigger dry_run attempt started_at completed_at duration_ms processed deleted failed bytes_recovered error details_json';

export const CLICKSTREAM_JOBS: TypedDocumentNode<{ listClickstreamSchedulerJobs: ClickstreamJob[] }> = gql`
  query ClickstreamSchedulerJobs {
    listClickstreamSchedulerJobs { ${JOB_FIELDS} }
  }
`;

export const MANAGE_CLICKSTREAM_JOB: TypedDocumentNode<{ manageClickstreamScheduler: ClickstreamJob }, MutationManageClickstreamSchedulerArgs> = gql`
  mutation ManageClickstreamScheduler($input: ClickstreamJobInput!) {
    manageClickstreamScheduler(input: $input) { ${JOB_FIELDS} }
  }
`;

export const RUN_CLICKSTREAM_JOB: TypedDocumentNode<{ runClickstreamJob: ClickstreamJobRun }, MutationRunClickstreamJobArgs> = gql`
  mutation RunClickstreamJob($job_key: String!, $dry_run: Boolean) {
    runClickstreamJob(job_key: $job_key, dry_run: $dry_run) { ${RUN_FIELDS} }
  }
`;

export const CANCEL_CLICKSTREAM_RUN: TypedDocumentNode<{ cancelClickstreamJobRun: boolean }, { run_id: string }> = gql`
  mutation CancelClickstreamJobRun($run_id: ID!) {
    cancelClickstreamJobRun(run_id: $run_id)
  }
`;

export const CLICKSTREAM_JOB_HISTORY = gql`
  query ClickstreamJobHistory($job_key: String, $status: String, $page: Int, $page_size: Int) {
    getClickstreamJobHistory(job_key: $job_key, status: $status, page: $page, page_size: $page_size) {
      total
      rows: runs { ${RUN_FIELDS} }
    }
  }
`;

export const CLICKSTREAM_AUDIT_LOGS = gql`
  query ClickstreamAuditLogs($category: String, $actor_id: ID, $action: String, $from: String, $to: String, $page: Int, $page_size: Int) {
    getClickstreamAuditLogs(category: $category, actor_id: $actor_id, action: $action, from: $from, to: $to, page: $page, page_size: $page_size) {
      total
      rows: logs { id category action outcome actor_kind actor_name reason message scope_json before_json after_json created_at }
    }
  }
`;
