import { z } from 'zod';

import type { Translate } from './translate';

/**
 * When a person's withdrawal requests fall due. The values are the server's
 * PayoutMode enum; the person picks one in their wallet, Finance may change it
 * in Finance › User Payout Cycles, and null means Duncit's default.
 */
export type PayoutCycle = 'IMMEDIATE' | 'WEEKLY' | 'MONTH_END';

/** Every cycle, in the order the pickers list them. */
export const PAYOUT_CYCLES: readonly PayoutCycle[] = ['IMMEDIATE', 'WEEKLY', 'MONTH_END'];

/** The picker value that stands for "follow Duncit's default" (the server's null). */
export const DEFAULT_PAYOUT_CYCLE = 'DEFAULT';

/** The copy key that names each cycle on every surface. */
export const PAYOUT_CYCLE_LABEL_KEYS: Readonly<Record<PayoutCycle, string>> = {
  IMMEDIATE: 'withdraw.cycle.immediate',
  WEEKLY: 'withdraw.cycle.weekly',
  MONTH_END: 'withdraw.cycle.monthEnd',
};

/** A picker value as the server's `mode` argument: the default is null. */
export function payoutCycleArg(value: string): PayoutCycle | null {
  return (PAYOUT_CYCLES as readonly string[]).includes(value) ? (value as PayoutCycle) : null;
}

/** Longest reason Finance may give; the server refuses longer. */
export const PAYOUT_CYCLE_REASON_MAX = 300;

/** Finance's change of someone's cycle: the cycle (or default) and why. */
export interface UserPayoutCycleValues {
  mode: string;
  reason: string;
}

export function makeUserPayoutCycleSchema(t: Translate) {
  return z.object({
    mode: z.enum([DEFAULT_PAYOUT_CYCLE, ...PAYOUT_CYCLES] as [string, ...string[]]),
    reason: z
      .string()
      .trim()
      .min(1, t('withdraw.cycle.reasonRequired'))
      .max(PAYOUT_CYCLE_REASON_MAX, t('withdraw.cycle.reasonTooLong', { vars: { max: PAYOUT_CYCLE_REASON_MAX } })),
  });
}
