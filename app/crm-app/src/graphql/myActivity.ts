import { gql } from '@/generated/graphql';

/** CRM home › Your recent activity — the portal home's read: the signed-in person's own calls, stage changes and manual logs. */
export const CrmAppMyActivityDocument = gql(`
  query CrmAppMyActivity($input: CrmMyActivityInput!) {
    crmMyActivity(input: $input) {
      from
      to
      bucket
      calls
      people_called
      status_changes
      manual_logs
      manual_logs_added
      manual_logs_edited
      manual_logs_deleted
      trend { period calls status_changes manual_logs }
    }
  }
`);
