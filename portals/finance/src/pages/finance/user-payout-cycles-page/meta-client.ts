import type { TableGqlClient } from '@duncit/table';
import type { PayoutCyclesMeta } from './queries';

interface PayoutCyclesAnswer {
  userPayoutCyclesTable: { currency_symbol: string; setup_missing: string[] };
}

/**
 * The client the table fetches through: it passes every query on untouched and
 * hands the page's own facts (currency, what Razorpay still lacks) to `onMeta`
 * from the same answer, so the page never asks twice.
 */
export function metaCapturingClient(client: TableGqlClient, onMeta: (meta: PayoutCyclesMeta) => void): TableGqlClient {
  return {
    query: async (options) => {
      const result = await client.query(options);
      const page = (result.data as PayoutCyclesAnswer).userPayoutCyclesTable;
      onMeta({ currency: page.currency_symbol, setupMissing: page.setup_missing });
      return result;
    },
  };
}
