import { CONVERSION_TABLE } from '@modules/finance/coin/coin.payoutConversion.service';
import type { FieldDocs } from '../field-docs';
import { tableText } from './table-text';

/** Loyalty › Duncit Coin › Payout Conversions: the coins Duncit turns into pod payouts. */
export const COIN_PAYOUT_CONVERSION_DOCS: FieldDocs = {
  'QUERY:coinPayoutConversionsTable': {
    summary:
      'Loyalty: completed pods whose payout converted Duncit Coins into money. Each row is the pod’s host release: the coins its attended bookings spent (₹1 each, funded by Duncit, never by the host or the venue), the attended money they sit inside, the host payout and where Finance stands on it.',
    args: { query: tableText(CONVERSION_TABLE, "the release id, the pod's title and the host's name") },
  },
  'QUERY:coinPayoutConversionStats': {
    summary:
      'Loyalty: what Duncit has funded by converting coins into pod payouts — on payouts Finance approved, and on payouts still waiting — with how many pods each covers.',
  },
};
