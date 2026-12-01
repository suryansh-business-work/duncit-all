import { useCallback, useMemo, useState } from 'react';
import { rowRangeCount, waSelection, type RowRange } from '@duncit/utils';

import type { WaPageInput, WaSelectionInput } from '@/generated/graphql/graphql';

const NONE: ReadonlySet<string> = new Set();

/** The order a view lists its rows in. */
type RowOrder = Pick<WaPageInput, 'sort_by' | 'sort_dir'>;
const SERVER_ORDER: RowOrder = {};

interface State {
  /** The view the choice was made on. */
  key: string;
  /** The same view in the order its rows were counted in. */
  rowsKey: string;
  ids: ReadonlySet<string>;
  all: boolean;
  /** Rows From to To of the view, when picked that way. */
  range: RowRange | null;
}
const EMPTY: State = { key: '', rowsKey: '', ids: NONE, all: false, range: null };

/** The shared selection as the API takes it; its query is the page input the list was read with. */
export const selectionInput = (
  ids: readonly string[],
  all: boolean,
  query: WaPageInput,
  range: RowRange | null,
): WaSelectionInput => waSelection(ids, all, { ...query }, range);

/**
 * Which rows an action covers: the ticked ones, a range of rows, or every row the view matches.
 * The choice belongs to one view, so a new search or filter starts over and
 * nobody acts on people they did not see. `query` is the set the view shows
 * (search, filters, list), without its page. A row range is counted in `order`,
 * so another order drops it.
 */
export function useSelection(query: WaPageInput, total: number, order: RowOrder = SERVER_ORDER) {
  const [state, setState] = useState(EMPTY);
  const key = useMemo(() => JSON.stringify(query), [query]);
  const rowsKey = useMemo(() => JSON.stringify([query, order]), [query, order]);
  const { ids, all } = state.key === key ? state : EMPTY;
  const range = state.rowsKey === rowsKey ? state.range : null;
  const picked = all ? total : ids.size;

  const toggle = useCallback(
    (id: string) =>
      setState((current) => {
        // Ticking a row is a choice of its own: it replaces "all matching" and a row range.
        const next = new Set(current.key === key && !current.all ? current.ids : NONE);
        if (!next.delete(id)) next.add(id);
        return { ...EMPTY, key, ids: next };
      }),
    [key],
  );
  const selectAll = useCallback(() => setState({ ...EMPTY, key, all: true }), [key]);
  /** Exactly these rows. */
  const selectIds = useCallback(
    (next: readonly string[]) => setState({ ...EMPTY, key, ids: new Set(next) }),
    [key],
  );
  const selectRows = useCallback(
    (next: RowRange) => setState({ ...EMPTY, key, rowsKey, range: next }),
    [key, rowsKey],
  );
  const clear = useCallback(() => setState(EMPTY), []);

  return {
    ids: [...ids],
    all,
    range,
    total,
    count: range ? rowRangeCount(range) : picked,
    has: (id: string) => all || ids.has(id),
    toggle,
    selectAll,
    selectIds,
    selectRows,
    clear,
    // Rows are counted in the order the list shows, so their query carries it.
    input: () => selectionInput([...ids], all, range ? { ...query, ...order } : query, range),
  };
}

export type Selection = ReturnType<typeof useSelection>;
