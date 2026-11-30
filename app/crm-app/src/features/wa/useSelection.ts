import { useCallback, useMemo, useState } from 'react';
import { waRowCount, waSelection, type WaRowRange } from '@duncit/utils';

import type { WaPageInput, WaSelectionInput } from '@/generated/graphql/graphql';

const NONE: ReadonlySet<string> = new Set();

interface State {
  /** The view the choice was made on. */
  key: string;
  ids: ReadonlySet<string>;
  all: boolean;
  /** Rows From to To of the view, when picked that way. */
  range: WaRowRange | null;
}
const EMPTY: State = { key: '', ids: NONE, all: false, range: null };

/** The shared selection as the API takes it; its query is the page input the list was read with. */
export const selectionInput = (
  ids: readonly string[],
  all: boolean,
  query: WaPageInput,
  range: WaRowRange | null = null,
): WaSelectionInput => waSelection(ids, all, { ...query }, range);

/**
 * Which rows an action covers: the ticked ones, a range of rows, or every row the view matches.
 * The choice belongs to one view, so a new search or filter starts over and
 * nobody acts on people they did not see. `query` is the set the view shows
 * (search, filters, list), without its page.
 */
export function useSelection(query: WaPageInput, total: number) {
  const [state, setState] = useState(EMPTY);
  const key = useMemo(() => JSON.stringify(query), [query]);
  const { ids, all, range } = state.key === key ? state : EMPTY;
  const picked = all ? total : ids.size;

  const toggle = useCallback(
    (id: string) =>
      setState((current) => {
        // Ticking a row is a choice of its own: it replaces "all matching" and a row range.
        const next = new Set(current.key === key && !current.all ? current.ids : NONE);
        if (!next.delete(id)) next.add(id);
        return { key, ids: next, all: false, range: null };
      }),
    [key],
  );
  const selectAll = useCallback(() => setState({ key, ids: NONE, all: true, range: null }), [key]);
  const selectRows = useCallback(
    (next: WaRowRange) => setState({ key, ids: NONE, all: false, range: next }),
    [key],
  );
  const clear = useCallback(() => setState(EMPTY), []);

  return {
    ids: [...ids],
    all,
    range,
    total,
    count: range ? waRowCount(range) : picked,
    has: (id: string) => all || ids.has(id),
    toggle,
    selectAll,
    selectRows,
    clear,
    input: () => selectionInput([...ids], all, query, range),
  };
}

export type Selection = ReturnType<typeof useSelection>;
