import { useCallback, useMemo, useState } from 'react';
import { useRowSelection, type TableQuerySnapshot } from '@duncit/table';
import { waSelection } from '@duncit/utils';
import type { LeadRow } from '../waLeads.gql';
import { leadsSetQuery, type LeadsScope } from './leadsView';

const NO_QUERY: TableQuerySnapshot = { query: { search: '', page: 1, pageSize: 25, sortBy: null, sortDir: 'asc', filters: [] }, total: 0 };
const leadId = (row: LeadRow) => row.id;

/** Which leads an action covers (`useRowSelection`), as the server takes them. */
export function useLeadSelection(scope: LeadsScope) {
  const [snapshot, setSnapshot] = useState<TableQuerySnapshot>(NO_QUERY);
  const query = useMemo(() => leadsSetQuery(snapshot.query, scope), [snapshot.query, scope]);
  const picked = useRowSelection({ setQuery: query, snapshot, getRowId: useCallback(leadId, []) });
  const { ids, all, range, rowsQuery } = picked;

  return {
    ...picked,
    /** The set the view shows, for an export of it. */
    query,
    selection: waSelection(ids, all, range ? rowsQuery : query, range),
    onQueryChange: setSnapshot,
  };
}

export type LeadSelection = ReturnType<typeof useLeadSelection>;
