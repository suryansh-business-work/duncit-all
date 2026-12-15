import { DEFAULT_PAYOUT_CYCLE, type PayoutCycle, type UserPayoutCycleValues } from '@duncit/forms/schemas';

export type { UserPayoutCycleValues };

/** The person being changed, as the table row has them. */
export interface CycleTarget {
  user_id: string;
  name: string;
  email: string;
  payout_mode_choice?: string | null;
  default_payout_mode: string;
}

/** The dialog opens on the person's current cycle (or the default) and an empty reason. */
export const startValues = (row: CycleTarget): UserPayoutCycleValues => ({
  mode: (row.payout_mode_choice as PayoutCycle | null | undefined) ?? DEFAULT_PAYOUT_CYCLE,
  reason: '',
});
