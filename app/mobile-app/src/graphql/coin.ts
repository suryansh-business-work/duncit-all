import { gql } from '@/generated/graphql';

/** Balance + the live earn rate — mWeb's MY_COIN_BALANCE. Kept separate from the
 * ledger so the sidebar card reads just the balance without the whole history. */
export const MobileMyCoinBalanceDocument = gql(`
  query MobileMyCoinBalance {
    myCoinBalance {
      balance
      lifetime_earned
      earn_pct
      shop_earn_pct
      pod_feedback_coins
    }
  }
`);

/** Balance + the full coin ledger — mWeb's MY_COIN_TRANSACTIONS. */
export const MobileMyCoinTransactionsDocument = gql(`
  query MobileMyCoinTransactions {
    myCoinBalance {
      balance
      lifetime_earned
      earn_pct
      shop_earn_pct
      pod_feedback_coins
      expiring_coins
      next_expiry_at
    }
    myCoinTransactions {
      id
      type
      amount
      balance_after
      source
      reason
      payment_id
      spend_amount
      earn_pct
      expires_at
      created_at
    }
  }
`);
