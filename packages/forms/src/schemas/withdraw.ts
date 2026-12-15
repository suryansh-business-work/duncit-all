import { z } from 'zod';

import type { Translate } from './translate';

/** How a payout leaves the wallet. The values are the server enum's members. */
export type WithdrawMethod = 'UPI' | 'IMPS' | 'NEFT';

/** Every payout method, in the order the picker lists them. */
export const WITHDRAW_METHODS: readonly WithdrawMethod[] = ['UPI', 'IMPS', 'NEFT'];

/**
 * The withdrawal form's own state — strings, because the amount box is one.
 * The money goes to one of the person's VERIFIED accounts (`myPayoutAccounts`),
 * picked by id: nobody types account details into a withdrawal any more.
 */
export interface WithdrawValues {
  amount: string;
  account_id: string;
}

export const blankWithdrawValues: WithdrawValues = { amount: '', account_id: '' };

/** A verified account as the withdraw picker needs it (from `myPayoutAccounts`). */
export interface PayoutAccountChoice {
  id: string;
  payout_method: WithdrawMethod;
}

/**
 * The withdrawal contract every wallet uses.
 *
 * @param max The wallet balance — nobody may withdraw more than they hold.
 * @param min The role-wise floor from Finance → Withdrawals. The server enforces
 *   TWO rules (balance ≥ min AND amount ≥ min); validating only the balance let
 *   someone with a healthy balance submit an under-floor amount and meet a raw
 *   server error instead of a field message. 0 disables the floor.
 * @param t The reader's translator — the messages are copy (rule 38).
 */
export function makeWithdrawSchema(max: number, min: number, t: Translate) {
  return z.object({
    amount: z
      .string()
      .refine((v) => Number(v) > 0, t('withdraw.enterAnAmount'))
      .refine((v) => Number(v) <= max, t('withdraw.maxAmount', { vars: { max } }))
      .refine((v) => min <= 0 || Number(v) >= min, t('withdraw.minimumAmount', { vars: { min } })),
    account_id: z.string().trim().min(1, t('withdraw.chooseAccount')),
  });
}

/** The `requestWithdrawal` input for a picked verified account. */
export interface WithdrawInput {
  amount: number;
  payout_method: WithdrawMethod;
  account_id: string;
}

/** Maps the validated values and the picked account onto the server's RequestWithdrawalInput. */
export function buildWithdrawInput(values: Readonly<WithdrawValues>, account: Readonly<PayoutAccountChoice>): WithdrawInput {
  return { amount: Number(values.amount), payout_method: account.payout_method, account_id: account.id };
}

/** The account a fresh withdraw form starts on: the first verified one, or none. */
export function defaultPayoutAccountId(accounts: readonly Pick<PayoutAccountChoice, 'id'>[]): string {
  return accounts[0]?.id ?? '';
}
