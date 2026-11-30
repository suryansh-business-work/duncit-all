import { useCallback, useMemo, useState } from 'react';
import { waSelection } from '@duncit/utils';

import type { WaPageInput, WaSelectionInput } from '@/generated/graphql/graphql';

const NONE: ReadonlySet<string> = new Set();

interface State {
  /** The view the choice was made on. */
  key: string;
  ids: ReadonlySet<string>;
  all: boolean;
}
const EMPTY: State = { key: '', ids: NONE, all: false };

/** The shared selection as the API takes it; its query is the page input the list was read with. */
export const selectionInput = (
  ids: readonly string[],
  all: boolean,
  query: WaPageInput,
): WaSelectionInput => waSelection(ids, all, { ...query }) as WaSelectionInput;

/**
 * Which rows an action covers: the ticked ones, or every row the view matches.
 * The choice belongs to one view, so a new search or filter starts over and
 * nobody acts on people they did not see. `query` is the set the view shows
 * (search, filters, list), without its page.
 */
export function useSelection(query: WaPageInput, total: number) {
  const [state, setState] = useState(EMPTY);
  const key = useMemo(() => JSON.stringify(query), [query]);
  const { ids, all } = state.key === key ? state : EMPTY;

  const toggle = useCallback(
    (id: string) =>
      setState((current) => {
        // Ticking a row is a choice of its own: it replaces "all matching".
        const next = new Set(current.key === key && !current.all ? current.ids : NONE);
        if (!next.delete(id)) next.add(id);
        return { key, ids: next, all: false };
      }),
    [key],
  );
  const selectAll = useCallback(() => setState({ key, ids: NONE, all: true }), [key]);
  const clear = useCallback(() => setState(EMPTY), []);

  return {
    ids: [...ids],
    all,
    total,
    count: all ? total : ids.size,
    has: (id: string) => all || ids.has(id),
    toggle,
    selectAll,
    clear,
    input: () => selectionInput([...ids], all, query),
  };
}

export type Selection = ReturnType<typeof useSelection>;
