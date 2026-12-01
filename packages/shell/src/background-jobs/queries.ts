import { gql } from '@apollo/client';

/** A long-running piece of work the signed-in person started — its shape and words are shared with the CRM app. */
export type {
  BackgroundJob,
  BackgroundJobFailure,
  BackgroundJobKind,
  BackgroundJobStatus,
} from '@duncit/utils';

export const BULK_DELETABLE_TABLES = gql`
  query BulkDeletableTables {
    bulkDeletableTables
  }
`;

export const MY_BACKGROUND_JOBS = gql`
  query MyBackgroundJobs {
    myBackgroundJobs {
      id
      kind
      table
      label
      url
      mode
      status
      total
      succeeded
      failed
      failures {
        id
        message
      }
      error_message
      created_at
      finished_at
    }
  }
`;

export const START_BULK_DELETE = gql`
  mutation StartBulkDelete($input: StartBulkDeleteInput!) {
    startBulkDelete(input: $input) {
      id
      status
    }
  }
`;

export const CANCEL_BACKGROUND_JOB = gql`
  mutation CancelBackgroundJob($id: ID!) {
    cancelBackgroundJob(id: $id) {
      id
      status
    }
  }
`;

export const DISMISS_BACKGROUND_JOB = gql`
  mutation DismissBackgroundJob($id: ID!) {
    dismissBackgroundJob(id: $id)
  }
`;

export const CLEAR_FINISHED_BACKGROUND_JOBS = gql`
  mutation ClearFinishedBackgroundJobs {
    clearFinishedBackgroundJobs
  }
`;
