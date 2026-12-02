import { gql, type TypedDocumentNode } from '@apollo/client';
import type { QueryUserAppTimeArgs, UserAppTime } from '@duncit/gql-types';

/**
 * Admin › User › Activity › Time in app: how long the member spends in the
 * Duncit app. One read; the server gives the tiles' numbers and the bars
 * already laid on calendar days and months of the admin zone.
 */
export const USER_APP_TIME: TypedDocumentNode<{ userAppTime: UserAppTime }, QueryUserAppTimeArgs> = gql`
  query AdminUserAppTime($user_id: ID!) {
    userAppTime(user_id: $user_id) {
      user_id
      today_ms
      last_7_days_ms
      last_30_days_ms
      this_month_ms
      lifetime_ms
      lifetime_sessions
      lifetime_active_days
      active_days_30
      avg_per_active_day_ms
      avg_session_ms
      avg_per_active_day_lifetime_ms
      avg_per_active_month_ms
      first_day
      daily {
        date
        time_ms
        sessions
      }
      monthly {
        month
        time_ms
        sessions
        active_days
      }
      platforms {
        key
        time_ms
      }
    }
  }
`;
