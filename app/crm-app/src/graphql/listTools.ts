import { gql } from '@/generated/graphql';

/** The changes people made to the rows a list shows (the portal grid's Change logs). */
export const CrmAppTableChangeLogsDocument = gql(`
  query CrmAppTableChangeLogs($table: String!, $variables: String!, $query: TableQueryInput) {
    tableChangeLogs(table: $table, variables: $variables, query: $query) {
      total
      rows { id doc_id action field old_value new_value actor_name actor_email created_at }
    }
  }
`);

/** The person's own table API token and the API's address (the portal grid's GET API dialog). */
export const CrmAppTableApiAccessDocument = gql(`
  query CrmAppTableApiAccess {
    myTableApiAccess { token base_url }
  }
`);
