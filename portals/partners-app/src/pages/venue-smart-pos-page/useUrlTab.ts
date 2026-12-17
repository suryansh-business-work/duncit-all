import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { TAB_PARAM } from '@duncit/tabs';
import type { ToolTabControl } from '@duncit/venue-smart/pos';

/**
 * A Venue Smart tool's tab held in the page URL (`?selectedtab=`), as every
 * console tab strip keeps it: a reload, a pasted link and Back land on the tab
 * that was open. A switch replaces the history entry instead of adding one.
 */
export function useUrlTab(): ToolTabControl {
  const [params, setParams] = useSearchParams();
  const value = params.get(TAB_PARAM);
  const onChange = useCallback(
    (next: string) =>
      setParams(
        (current) => {
          const out = new URLSearchParams(current);
          out.set(TAB_PARAM, next);
          return out;
        },
        { replace: true },
      ),
    [setParams],
  );
  return useMemo(() => ({ value, onChange }), [value, onChange]);
}
