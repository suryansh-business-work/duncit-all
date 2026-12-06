import { gql } from '@apollo/client';

/** One page of the verification trail, newest first; user_id narrows it to one person. */
export const VERIFICATION_LOGS_TABLE = gql`
  query VerificationLogsTable($user_id: ID, $query: TableQueryInput) {
    verificationLogsTable(user_id: $user_id, query: $query) {
      total
      rows {
        id
        user_id
        user_name
        actor_id
        actor_name
        type
        vendor
        action
        outcome
        message
        detail_last4
        test_mode
        created_at
      }
    }
  }
`;
