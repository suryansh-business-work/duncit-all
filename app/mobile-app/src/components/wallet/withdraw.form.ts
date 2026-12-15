import {
  buildWithdrawInput as buildSharedWithdrawInput,
  type PayoutAccountChoice,
  type WithdrawValues,
} from '@duncit/forms/schemas';

import type { RequestWithdrawalInput } from '@/generated/graphql/graphql';

/**
 * The withdrawal contract, from @duncit/forms/schemas — mWeb and the partner
 * console validate the identical rules against the identical sentences.
 * Money goes only to a verified account the person picks, never to typed details.
 */
export {
  blankWithdrawValues,
  defaultPayoutAccountId,
  makeWithdrawSchema,
  makeWithdrawSchema as buildWithdrawSchema,
  type PayoutAccountChoice,
  type WithdrawValues,
} from '@duncit/forms/schemas';

/**
 * Maps the validated values and the picked account onto RequestWithdrawalInput.
 *
 * The generated `WithdrawalMethod` enum is a string enum whose members ARE
 * 'UPI' | 'IMPS' | 'NEFT', so the shared builder's output already matches; the
 * assertion only tells TypeScript that.
 */
export function buildWithdrawInput(
  values: WithdrawValues,
  account: PayoutAccountChoice,
): RequestWithdrawalInput {
  return buildSharedWithdrawInput(values, account) as RequestWithdrawalInput;
}
