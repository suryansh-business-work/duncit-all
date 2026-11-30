import { useCallback, useMemo, useRef, useState } from 'react';
import type { TableQuerySnapshot } from '@duncit/table';
import { waSelection } from '@duncit/utils';
import type { LeadRow } from '../waLeads.gql';
import { leadsSetQuery, type LeadsScope } from './leadsView';

const NO_QUERY: TableQuerySnapshot = { query: { search: '', page: 1, pageSize: 25, sortBy: null, sortDir: 'asc', filters: [] }, total: 0 };

/**
 * Which leads an action covers: the ticked rows, or every lead the current view matches. "Every one"
 * belongs to the view it was chosen on; a new search, filter or list starts over, so nobody writes to
 * people they never looked at.
 */
export function useLeadSelection(scope: LeadsScope) {
  const [ids, setIds] = useState<string[]>([]);
  const [allOf, setAllOf] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<TableQuerySnapshot>(NO_QUERY);
  const clearRef = useRef<(() => void) | null>(null);

  const query = useMemo(() => leadsSetQuery(snapshot.query, scope), [snapshot.query, scope]);
  const viewKey = JSON.stringify(query);
  const all = allOf === viewKey;
  const count = all ? snapshot.total : ids.length;

  const onSelect = useCallback((rows: LeadRow[]) => setIds(rows.map((row) => row.id)), []);
  const clear = useCallback(() => {
    clearRef.current?.();
    setIds([]);
    setAllOf(null);
  }, []);

  return {
    ids,
    all,
    count,
    total: snapshot.total,
    /** The set the view shows, for an export of it. */
    query,
    selection: waSelection(ids, all, query),
    selectAll: () => setAllOf(viewKey),
    clear,
    clearRef,
    onSelect,
    onQueryChange: setSnapshot,
  };
}

export type LeadSelection = ReturnType<typeof useLeadSelection>;
