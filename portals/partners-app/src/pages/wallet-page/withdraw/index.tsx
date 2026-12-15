/**
 * The rules and shapes come from @duncit/forms/schemas — re-exported here so the
 * page's existing imports keep working while the contract lives in one place.
 */
export {
  blankWithdrawValues,
  buildWithdrawInput,
  defaultPayoutAccountId,
  makeWithdrawSchema,
  makeWithdrawSchema as buildWithdrawSchema,
  type WithdrawValues,
} from '@duncit/forms/schemas';
export type { PayoutAccount } from './withdraw.types';
export { default as WithdrawForm } from './withdraw.form';
