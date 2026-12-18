import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { TAB_PARAM } from './useTabParam';

/** The raw URL tab of a component that owns its own tab list. */
export interface TabParamValue {
  /** What the URL says, or null when it says nothing; the component resolves it against its tabs. */
  value: string | null;
  onChange: (next: string) => void;
}

/**
 * `useTabParam` for a component that draws its OWN strip: a shared tool (a
 * Venue Smart POS, say) knows its tabs and its fallback, so the page that
 * mounts it only carries the selection in the URL. Same contract as
 * `useTabParam`: `?selectedtab=` (or `param`), and a switch REPLACES the
 * history entry instead of adding one.
 */
export function useTabParamValue(param: string = TAB_PARAM): TabParamValue {
  const [params, setParams] = useSearchParams();
  const value = params.get(param);
  const onChange = useCallback(
    (next: string) =>
      setParams(
        (current) => {
          const out = new URLSearchParams(current);
          out.set(param, next);
          return out;
        },
        { replace: true },
      ),
    [setParams, param],
  );
  return useMemo(() => ({ value, onChange }), [value, onChange]);
}
