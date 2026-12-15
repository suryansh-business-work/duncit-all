/**
 * The host wallet's withdrawal shapes.
 *
 * The rules themselves live in @duncit/forms/schemas — the partner console and
 * the native app ask for the identical withdrawal, and three copies is how one
 * of them ended up validating the amount in hard-coded English.
 */
export { blankWithdrawValues, type WithdrawValues } from '@duncit/forms/schemas';

/** One verified account from `myPayoutAccounts`, its destination masked. */
export interface PayoutAccount {
  id: string;
  source: string;
  label: string;
  payout_method: 'UPI' | 'IMPS' | 'NEFT';
  account_holder_name: string;
  destination_masked: string;
}
