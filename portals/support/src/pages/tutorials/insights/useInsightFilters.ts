import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { format, subDays } from 'date-fns';

/** The windows the page offers, in days. */
export const INSIGHT_RANGES = [7, 28, 90, 365] as const;
export const DEFAULT_INSIGHT_RANGE = 28;

const DAY_KEY = 'yyyy-MM-dd';

/** The last `days` days up to `today`, both ends included. */
export function rangeOf(days: number, today: Date): { from: string; to: string } {
  return { from: format(subDays(today, days - 1), DAY_KEY), to: format(today, DAY_KEY) };
}

/** The days and the learning shown, both in the URL so a link reproduces the view. */
export function useInsightFilters() {
  const [params, setParams] = useSearchParams();
  const asked = Number(params.get('days'));
  const days = (INSIGHT_RANGES as readonly number[]).includes(asked) ? asked : DEFAULT_INSIGHT_RANGE;
  const tutorialId = params.get('learning') ?? '';
  const setParam = useCallback(
    (name: string, value: string) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value) next.set(name, value);
          else next.delete(name);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const range = useMemo(() => rangeOf(days, new Date()), [days]);
  return {
    days,
    tutorialId,
    range,
    setDays: (value: number) => setParam('days', String(value)),
    setTutorialId: (value: string) => setParam('learning', value),
  };
}
