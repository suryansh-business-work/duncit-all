import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { dateOfMonthKey, monthKeyOf } from '@duncit/utils';

export const MONTH_PARAM = 'month';

export interface MonthParam {
  /** YYYY-MM */
  month: string;
  /** The first of that month, at local midnight. */
  start: Date;
  setMonth: (next: string) => void;
}

/**
 * The month on screen, held in `?month=YYYY-MM` so a reload, a shared link
 * and Back all show the same month. Anything unreadable there means this
 * month. Moving replaces the history entry: a month is a view of the page.
 */
export function useMonthParam(): MonthParam {
  const [params, setParams] = useSearchParams();
  const asked = dateOfMonthKey(params.get(MONTH_PARAM));
  const now = new Date();
  const start = asked ?? new Date(now.getFullYear(), now.getMonth(), 1);
  const setMonth = useCallback(
    (next: string) =>
      setParams(
        (current) => {
          const updated = new URLSearchParams(current);
          updated.set(MONTH_PARAM, next);
          return updated;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { month: monthKeyOf(start), start, setMonth };
}
