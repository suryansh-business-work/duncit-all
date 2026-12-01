import { useCallback, useState } from 'react';

const NONE: ReadonlySet<string> = new Set();

/**
 * Which rows of a list are ticked. The choice belongs to one view (`viewKey`):
 * a new search or filter starts over, so nobody acts on rows they did not see.
 */
export function useRowTicks(viewKey: string) {
  const [state, setState] = useState({ key: viewKey, ids: NONE });
  const ids = state.key === viewKey ? state.ids : NONE;

  const toggle = useCallback(
    (id: string) =>
      setState((current) => {
        const next = new Set(current.key === viewKey ? current.ids : NONE);
        if (!next.delete(id)) next.add(id);
        return { key: viewKey, ids: next };
      }),
    [viewKey],
  );
  const setAll = useCallback(
    (all: readonly string[]) => setState({ key: viewKey, ids: new Set(all) }),
    [viewKey],
  );
  const clear = useCallback(() => setState({ key: viewKey, ids: NONE }), [viewKey]);

  return {
    ids: [...ids],
    count: ids.size,
    has: (id: string) => ids.has(id),
    toggle,
    setAll,
    clear,
  };
}

export type RowTicks = ReturnType<typeof useRowTicks>;
