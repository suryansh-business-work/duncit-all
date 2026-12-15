import type { useTranslation } from '@duncit/app-settings';
import { PAYOUT_CYCLE_LABEL_KEYS, PAYOUT_CYCLES, type PayoutCycle } from '@duncit/forms/schemas';
import { RECORD_CHECK_META, type RecordCheckStatus } from '@duncit/verification';

type Translate = ReturnType<typeof useTranslation>['t'];

/** A person's own ₹1 check status, worded like the record checks Finance already reads. */
const BANK_STATUS: Record<string, RecordCheckStatus> = {
  NOT_STARTED: 'NOT_VERIFIED',
  PENDING: 'IN_PROGRESS',
  APPROVED: 'VERIFIED',
  REJECTED: 'FAILED',
};

export const bankStatusLabel = (t: Translate, status: string) => t(RECORD_CHECK_META[BANK_STATUS[status] ?? 'NOT_VERIFIED'].labelKey);

export const cycleLabel = (t: Translate, cycle: PayoutCycle) => t(PAYOUT_CYCLE_LABEL_KEYS[cycle]);

/** The cycle column's filter: only a person's own choice can be filtered on. */
export const cycleOptions = (t: Translate) => PAYOUT_CYCLES.map((value) => ({ value, label: cycleLabel(t, value) }));

/** "Weekly", or "Duncit's default (Weekly)" when the person has not chosen. */
export const cycleCell = (t: Translate, choice: PayoutCycle | null | undefined, fallback: PayoutCycle) =>
  choice ? cycleLabel(t, choice) : t('withdraw.cycle.default', { vars: { cycle: cycleLabel(t, fallback) } });
