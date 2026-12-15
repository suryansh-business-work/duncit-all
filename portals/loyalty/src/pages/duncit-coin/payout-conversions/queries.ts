import { gql } from '@apollo/client';

export type PayoutStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

/** One completed pod whose payout converted coins, read off its host release. */
export interface PayoutConversionRow {
  id: string;
  release_id: string;
  pod_id: string;
  pod_title: string;
  host_name: string;
  /** Coins converted at 1 each — what Duncit funds of this payout. */
  coins_converted: number;
  attended_total: number;
  host_payout: number;
  status: PayoutStatus;
  requested_at: string;
  reviewed_at: string | null;
}

export interface PayoutConversionStats {
  converted_paid: number;
  converted_pending: number;
  pods_paid: number;
  pods_pending: number;
  currency_symbol: string;
}

export const COIN_PAYOUT_CONVERSIONS_TABLE = gql`
  query AdminCoinPayoutConversionsTable($query: TableQueryInput) {
    coinPayoutConversionsTable(query: $query) {
      total
      page
      page_size
      rows {
        id
        release_id
        pod_id
        pod_title
        host_name
        coins_converted
        attended_total
        host_payout
        status
        requested_at
        reviewed_at
      }
    }
  }
`;

export const COIN_PAYOUT_CONVERSION_STATS = gql`
  query AdminCoinPayoutConversionStats {
    coinPayoutConversionStats {
      converted_paid
      converted_pending
      pods_paid
      pods_pending
      currency_symbol
    }
  }
`;

/** Where the coin payout conversions live in this console. */
export const PAYOUT_CONVERSIONS_PATH = '/duncit-coin/payout-conversions';
