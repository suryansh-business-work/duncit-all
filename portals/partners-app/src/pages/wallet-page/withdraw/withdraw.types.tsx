/**
 * The partner wallet's withdrawal shapes.
 *
 * The rules themselves live in @duncit/forms/schemas — mWeb and the native app
 * ask for the identical withdrawal: an amount, and one of the person's verified accounts.
 */
export { blankWithdrawValues, type WithdrawValues } from '@duncit/forms/schemas';

/** One verified account from `myPayoutAccounts`, its destination masked. */
export interface PayoutAccount {
  id: string;
  label: string;
  payout_method: 'UPI' | 'IMPS' | 'NEFT';
  account_holder_name: string;
  destination_masked: string;
}
