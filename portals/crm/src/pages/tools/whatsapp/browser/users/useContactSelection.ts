import { useCallback, useMemo, useRef, useState } from 'react';
import { tableQueryToGql, type TableQuerySnapshot, type TableQueryState } from '@duncit/table';
import { waSelection, type WaSelection } from '@duncit/utils';
import type { WaTableScope } from '../../../../../components/wa-shared/useWaTableFetch';
import type { ContactRow } from '../browser.gql';

/** What "every row that matches" means: the search, the filters and the group, community or account, not the page. */
function viewQuery(query: TableQueryState, scope: WaTableScope) {
  const { search, filters } = tableQueryToGql(query).query;
  const { group_jid = null, community_jid = null, account = null } = scope;
  return { search, filters, group_jid, community_jid, ...(account ? { account } : {}) };
}

/**
 * Who is selected: the ticked rows of this page, or everyone the view matches. "Everyone" belongs to
 * one view, so a new search or filter drops it and nobody acts on people they did not see counted.
 */
export function useContactSelection(scope: WaTableScope) {
  const [rows, setRows] = useState<ContactRow[]>([]);
  const [snapshot, setSnapshot] = useState<TableQuerySnapshot | null>(null);
  const [allOf, setAllOf] = useState<string | null>(null);
  const clearRef = useRef<(() => void) | null>(null);

  const query = useMemo(() => (snapshot ? viewQuery(snapshot.query, scope) : null), [snapshot, scope]);
  const viewKey = JSON.stringify(query);
  const total = snapshot?.total ?? 0;
  const all = query !== null && allOf === viewKey;

  const selectAll = useCallback(() => setAllOf(viewKey), [viewKey]);
  const clear = useCallback(() => {
    setAllOf(null);
    clearRef.current?.();
  }, []);
  const selection = useCallback(
    (): WaSelection =>
      waSelection(
        rows.map((row) => row.id),
        all,
        query ?? {},
      ),
    [rows, all, query],
  );
  const tableSelection = useMemo(
    () => ({
      onChange: (next: ContactRow[]) => {
        setRows(next);
        // Ticking a row is a choice of its own; an emptied page (a page turn) is not.
        if (next.length > 0) setAllOf(null);
      },
      clearRef,
    }),
    [],
  );

  return { total, all, count: all ? total : rows.length, selectAll, clear, selection, tableSelection, onQueryChange: setSnapshot };
}

export type ContactSelection = ReturnType<typeof useContactSelection>;
