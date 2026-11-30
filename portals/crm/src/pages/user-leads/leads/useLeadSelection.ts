import { useCallback, useMemo, useRef, useState } from 'react';
import type { TableQuerySnapshot } from '@duncit/table';
import { waRowCount, waSelection, type WaRowRange } from '@duncit/utils';
import type { LeadRow } from '../waLeads.gql';
import { leadsSetQuery, type LeadsScope } from './leadsView';

const NO_QUERY: TableQuerySnapshot = { query: { search: '', page: 1, pageSize: 25, sortBy: null, sortDir: 'asc', filters: [] }, total: 0 };

/**
 * Which leads an action covers: the ticked rows, rows From to To, or every lead the current view
 * matches. "Every one" and a row range belong to the view they were chosen on; a new search, filter or
 * list (and, for rows, a new sort) starts over, so nobody acts on people they never looked at.
 */
export function useLeadSelection(scope: LeadsScope) {
  const [ids, setIds] = useState<string[]>([]);
  const [allOf, setAllOf] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<TableQuerySnapshot>(NO_QUERY);
  const [rangeOf, setRangeOf] = useState<{ key: string; range: WaRowRange } | null>(null);
  const clearRef = useRef<(() => void) | null>(null);

  const query = useMemo(() => leadsSetQuery(snapshot.query, scope), [snapshot.query, scope]);
  const viewKey = JSON.stringify(query);
  const all = allOf === viewKey;
  // Rows are counted in the order the table shows, so their query carries the sort.
  const rowsQuery = useMemo(() => ({ ...query, sort_by: snapshot.query.sortBy, sort_dir: snapshot.query.sortDir }), [query, snapshot.query]);
  const rowsKey = JSON.stringify(rowsQuery);
  const range = rangeOf?.key === rowsKey ? rangeOf.range : null;
  const picked = all ? snapshot.total : ids.length;
  const count = range ? waRowCount(range) : picked;

  const onSelect = useCallback((rows: LeadRow[]) => {
    setIds(rows.map((row) => row.id));
    // A tick is a choice of its own: it replaces a row range.
    if (rows.length > 0) setRangeOf(null);
  }, []);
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
    /** The set the view shows, for an export of it. */
    query,
    selection: waSelection(ids, all, range ? rowsQuery : query, range),
    selectAll: () => {
      setRangeOf(null);
      setAllOf(viewKey);
    },
    selectRows: (next: WaRowRange) => {
      clear();
      setRangeOf({ key: rowsKey, range: next });
    },
    clear,
    clearRef,
    onSelect,
    onQueryChange: setSnapshot,
  };
}

export type LeadSelection = ReturnType<typeof useLeadSelection>;
