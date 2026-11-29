import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/** The windows the dashboard offers, in days including today. */
export const DAY_OPTIONS = [7, 30, 90] as const;
export type DayOption = (typeof DAY_OPTIONS)[number];
/** The window the dashboard opens on (the server's own default). */
export const DEFAULT_DAYS: DayOption = 30;
/** The query key the window rides in, so a reload or a shared link keeps it. */
export const DAYS_PARAM = 'days';

/** A `?days=` value as one of the offered windows; anything else is the default. */
export function parseDays(raw: string | null): DayOption {
  const value = Number(raw);
  return DAY_OPTIONS.find((option) => option === value) ?? DEFAULT_DAYS;
}

/**
 * The dashboard's window, held in the URL rather than in state. A switch
 * REPLACES the history entry: a window is a view of the page, not a place.
 */
export function useDashboardDays() {
  const [params, setParams] = useSearchParams();
  const days = parseDays(params.get(DAYS_PARAM));
  const setDays = useCallback(
    (next: DayOption) => {
      const updated = new URLSearchParams(params);
      updated.set(DAYS_PARAM, String(next));
      setParams(updated, { replace: true });
    },
    [params, setParams],
  );
  return { days, setDays };
}
