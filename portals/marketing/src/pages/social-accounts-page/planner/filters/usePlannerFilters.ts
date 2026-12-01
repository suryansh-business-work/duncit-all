import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { QUALITY_FILTERS, STATUS_FILTERS, oneOfList, type PlannerFilters } from './filters';

/** Each filter's own place in the address. */
const PARAMS = { status: 'post_status', label: 'label', quality: 'quality', search: 'q' } as const;

/**
 * The calendar's filters, kept in the address so a reload or a shared link
 * opens the same view. Other parameters on the page are left as they are, and
 * a change replaces the history entry.
 */
export function usePlannerFilters() {
  const [params, setParams] = useSearchParams();

  const filters = useMemo<PlannerFilters>(
    () => ({
      status: oneOfList(STATUS_FILTERS, params.get(PARAMS.status)),
      label: params.get(PARAMS.label) || null,
      quality: oneOfList(QUALITY_FILTERS, params.get(PARAMS.quality)),
      search: params.get(PARAMS.search) ?? '',
    }),
    [params]
  );

  const setFilters = useCallback(
    (change: Partial<PlannerFilters>) => {
      setParams(
        (current) => {
          const query = new URLSearchParams(current);
          for (const [name, value] of Object.entries(change)) {
            const param = PARAMS[name as keyof PlannerFilters];
            if (value) query.set(param, value);
            else query.delete(param);
          }
          return query;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  const clear = useCallback(() => setFilters({ status: null, label: null, quality: null, search: '' }), [setFilters]);

  return { filters, setFilters, clear };
}
