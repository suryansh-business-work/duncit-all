import { gql } from '@/generated/graphql';

/**
 * The person's background work on the server (bulk deletes, re-scores, bulk
 * email checks, lead discovery) — the portal header's own operations.
 */
export const CrmAppBackgroundJobsDocument = gql(`
  query CrmAppBackgroundJobs {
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
      failures { id message }
      error_message
      created_at
      finished_at
    }
  }
`);

/** The \`<name>Table\` queries this person may bulk delete from. */
export const CrmAppBulkDeletableTablesDocument = gql(`
  query CrmAppBulkDeletableTables {
    bulkDeletableTables
  }
`);

export const CrmAppStartBulkDeleteDocument = gql(`
  mutation CrmAppStartBulkDelete($input: StartBulkDeleteInput!) {
    startBulkDelete(input: $input) { id status }
  }
`);

export const CrmAppCancelBackgroundJobDocument = gql(`
  mutation CrmAppCancelBackgroundJob($id: ID!) {
    cancelBackgroundJob(id: $id) { id status }
  }
`);

export const CrmAppDismissBackgroundJobDocument = gql(`
  mutation CrmAppDismissBackgroundJob($id: ID!) {
    dismissBackgroundJob(id: $id)
  }
`);

export const CrmAppClearBackgroundJobsDocument = gql(`
  mutation CrmAppClearBackgroundJobs {
    clearFinishedBackgroundJobs
  }
`);
