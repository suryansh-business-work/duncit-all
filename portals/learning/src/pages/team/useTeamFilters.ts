import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { useDateFormat } from '@duncit/app-settings';
import { defaultRange, isDayKey, rangeProblem, type RangeProblem } from '../../lib/range';

export interface TeamFilters {
  portal: string | null;
  from: string;
  to: string;
  /** Why the range cannot be asked for; the screens ask the server nothing until it is fixed. */
  problem: RangeProblem;
  setPortal: (portal: string | null) => void;
  setFrom: (day: string | null) => void;
  setTo: (day: string | null) => void;
  /** The filters as a query string, to carry from the team list to a person's report. */
  query: string;
}

/**
 * The team screens' filters, kept in the address (`?portal=&from=&to=`) so a
 * report can be shared and the back button restores it. The range opens on the
 * last month in the admin-configured timezone.
 */
export function useTeamFilters(): TeamFilters {
  const { dayKey, now } = useDateFormat({ timeZoneAware: true });
  const [params, setParams] = useSearchParams();
  const fallback = defaultRange(dayKey(now()));
  const fromParam = params.get('from');
  const toParam = params.get('to');
  const from = isDayKey(fromParam) ? fromParam : fallback.from;
  const to = isDayKey(toParam) ? toParam : fallback.to;
  const portal = params.get('portal') || null;

  const set = useCallback(
    (name: string, value: string | null) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value) next.set(name, value);
          else next.delete(name);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const problem = rangeProblem(from, to);
  const kept = new URLSearchParams();
  if (portal) kept.set('portal', portal);
  kept.set('from', from);
  kept.set('to', to);
  return {
    portal,
    from,
    to,
    problem,
    setPortal: (next) => set('portal', next),
    setFrom: (day) => set('from', day),
    setTo: (day) => set('to', day),
    query: kept.toString(),
  };
}
