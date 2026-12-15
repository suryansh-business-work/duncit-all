import { gql } from '@apollo/client';
import type { CrmMyActivity, CrmMyActivityPoint } from '@duncit/gql-types';

/**
 * CRM home › Your recent activity: the signed-in person's calls, lead stage
 * changes and manual logs for a window of days, counted on the server — the
 * same read the Duncit CRM app's Home tab makes.
 */
export const MY_ACTIVITY = gql`
  query CrmMyActivity($input: CrmMyActivityInput!) {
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
`;

export type MyActivity = Omit<CrmMyActivity, '__typename' | 'generated_at' | 'trend'> & { trend: ActivityPoint[] };
export type ActivityPoint = Omit<CrmMyActivityPoint, '__typename'>;
