import { useCallback, useMemo, useRef, useState } from 'react';
import type { TableQueryState } from './types';

/** Rows of a view in the order it lists them, counted from 1, both ends included. */
export interface PickedRows {
  from: number;
  to: number;
}

interface Options<TRow, TQuery> {
  /** The set the view covers, whatever page or order it is in. Must change when the set does. */
  setQuery: TQuery;
  /** What the table shows now: how many rows the set has and the order they are in. */
  snapshot: { query: Pick<TableQueryState, 'sortBy' | 'sortDir'>; total: number };
  getRowId: (row: TRow) => string;
}

/**
 * Which rows an action covers: the ticked ones, rows From to To, or every row the view matches.
 * "Every one" belongs to the set it was chosen on, and a row range to that set in that order, so a
 * new search, filter (or, for rows, sort) starts over and nobody acts on rows they never looked at.
 * Wire `onSelect` and `clearRef` into the table's `selection`.
 */
export function useRowSelection<TRow, TQuery extends object>({ setQuery, snapshot, getRowId }: Options<TRow, TQuery>) {
  const [ids, setIds] = useState<string[]>([]);
  const [allOf, setAllOf] = useState<string | null>(null);
  const [rangeOf, setRangeOf] = useState<{ key: string; range: PickedRows } | null>(null);
  const clearRef = useRef<(() => void) | null>(null);

  const viewKey = JSON.stringify(setQuery);
  const { sortBy, sortDir } = snapshot.query;
  // Rows are counted in the order the table shows, so their query carries the sort.
  const rowsQuery = useMemo(() => ({ ...setQuery, sort_by: sortBy, sort_dir: sortDir }), [setQuery, sortBy, sortDir]);
  const rowsKey = JSON.stringify(rowsQuery);
  const all = allOf === viewKey;
  const range = rangeOf?.key === rowsKey ? rangeOf.range : null;
  const picked = all ? snapshot.total : ids.length;
  const count = range ? range.to - range.from + 1 : picked;

  const onSelect = useCallback(
    (rows: TRow[]) => {
      setIds(rows.map(getRowId));
      // A tick is a choice of its own: it replaces a row range.
      if (rows.length > 0) setRangeOf(null);
    },
    [getRowId]
  );
  const clear = useCallback(() => {
    clearRef.current?.();
    setIds([]);
    setAllOf(null);
    setRangeOf(null);
  }, []);

  return {
    ids,
    all,
    range,
    count,
    total: snapshot.total,
    rowsQuery,
    onSelect,
    clear,
    clearRef,
    selectAll: () => {
      setRangeOf(null);
      setAllOf(viewKey);
    },
    selectRows: (next: PickedRows) => {
      clear();
      setRangeOf({ key: rowsKey, range: next });
    },
  };
}
