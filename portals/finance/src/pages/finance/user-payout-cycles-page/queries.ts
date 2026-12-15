import { gql } from '@apollo/client';
import type { UserPayoutCycleRow } from '@duncit/gql-types';

export type { UserPayoutCycleRow };

/** Everyone who can withdraw, with their payout cycle, ₹1 check and masked account. */
export const USER_PAYOUT_CYCLES_TABLE = gql`
  query UserPayoutCyclesTable($query: TableQueryInput) {
    userPayoutCyclesTable(query: $query) {
      total
      currency_symbol
      setup_missing
      rows {
        user_id
        name
        email
        phone
        withdrawer_role
        payout_mode
        payout_mode_choice
        default_payout_mode
        next_payout_at
        payout_mode_reason
        balance
        bank_verification
        bank_destination
      }
    }
  }
`;

/** Finance changes one person's cycle; the reason goes into their change log. */
export const SET_USER_PAYOUT_CYCLE = gql`
  mutation SetUserPayoutCycle($user_id: ID!, $mode: PayoutMode, $reason: String!) {
    setUserPayoutCycle(user_id: $user_id, mode: $mode, reason: $reason) {
      user_id
      payout_mode_choice
    }
  }
`;

/** What the page reads from each table page besides its rows. */
export interface PayoutCyclesMeta {
  currency: string;
  setupMissing: string[];
}
