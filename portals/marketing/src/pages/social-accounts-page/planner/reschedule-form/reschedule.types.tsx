import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { TimeChange } from '../bulk/useBulkChanges';

export const SHIFT_UNITS = ['DAYS', 'HOURS', 'MINUTES'] as const;
export type ShiftUnit = (typeof SHIFT_UNITS)[number];

export const UNIT_LABEL: Record<ShiftUnit, string> = {
  DAYS: 'marketing.planner.unitDays',
  HOURS: 'marketing.planner.unitHours',
  MINUTES: 'marketing.planner.unitMinutes',
};

const MINUTES: Record<ShiftUnit, number> = { DAYS: 24 * 60, HOURS: 60, MINUTES: 1 };
const YEAR_MINUTES = 365 * MINUTES.DAYS;
/** A minute of grace, matching the server, so "now-ish" is not refused as the past. */
const PAST_GRACE_MS = 60_000;

export interface RescheduleFormValues {
  mode: 'TIME' | 'SHIFT';
  /** ISO string; '' when not picked. */
  at: string;
  /** As typed; a whole number, back when negative. */
  amount: string;
  unit: ShiftUnit;
}

const isAhead = (at: string): boolean => Date.parse(at) >= Date.now() - PAST_GRACE_MS;

const minutesOf = (values: Pick<RescheduleFormValues, 'amount' | 'unit'>): number => Number(values.amount) * MINUTES[values.unit];

function isShift(values: RescheduleFormValues): boolean {
  const minutes = minutesOf(values);
  return Number.isInteger(Number(values.amount)) && minutes !== 0 && Math.abs(minutes) <= YEAR_MINUTES;
}

/** Only what the chosen way of moving needs is judged. */
export const rescheduleSchema = (t: Translate) =>
  z
    .object({
      mode: z.enum(['TIME', 'SHIFT']),
      at: z.string(),
      amount: z.string().trim(),
      unit: z.enum(SHIFT_UNITS),
    })
    .superRefine((values, ctx) => {
      if (values.mode === 'TIME' && !isAhead(values.at)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['at'], message: t('marketing.planner.pickTime') });
      }
      if (values.mode === 'SHIFT' && !isShift(values)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['amount'], message: t('marketing.planner.pickShift') });
      }
    });

/** One post starts from the time it has; several start by being moved a day on, so they keep their distance. */
export const rescheduleValues = (count: number, at: string | null): RescheduleFormValues => ({
  mode: count > 1 ? 'SHIFT' : 'TIME',
  at: count > 1 ? '' : (at ?? ''),
  amount: '1',
  unit: 'DAYS',
});

export const timeChangeOf = (values: RescheduleFormValues): TimeChange =>
  values.mode === 'TIME' ? { scheduled_at: values.at } : { shift_minutes: minutesOf(values) };

export interface RescheduleFormProps {
  /** How many posts move. */
  count: number;
  /** The time a single post has now; null for a draft with no date. */
  at: string | null;
  onCancel: () => void;
  onSubmit: (change: TimeChange) => Promise<unknown>;
}
