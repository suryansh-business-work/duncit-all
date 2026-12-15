import { useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { TableFetch } from '@duncit/table';
import type { DateWindowValues } from '../../msg91-otp/date-window';
import type { NumberFilterValues } from './number-filter';
import { VOBIZ_CALL_RECORDS, type VobizRecordPage, type VobizRecordRow } from '../queries';

const searchText = (row: VobizRecordRow) => `${row.uuid} ${row.from} ${row.to} ${row.hangup_cause}`.toLowerCase();

/**
 * Vobiz's own call records as DuncitTable rows. Vobiz pages them by page and
 * per_page and cannot search or sort, so the grid's page and size are passed
 * through, and its search narrows the page Vobiz returned. The last page read
 * is kept for the summary strip and Vobiz's own error. The caller and callee
 * numbers are asked of Vobiz itself (blank = any number).
 */
export function useVobizRecords(range: DateWindowValues, numbers: NumberFilterValues) {
  const client = useApolloClient();
  const [page, setPage] = useState<VobizRecordPage | null>(null);
  const fetchRows = useMemo<TableFetch<VobizRecordRow>>(
    () => async (q) => {
      const { data } = await client.query({
        query: VOBIZ_CALL_RECORDS,
        variables: {
          page: q.page,
          per_page: q.pageSize,
          start_date: range.start,
          end_date: range.end,
          from_number: numbers.from || undefined,
          to_number: numbers.to || undefined,
        },
        fetchPolicy: 'network-only',
      });
      const result = data?.vobizCallRecords;
      if (!result) return { rows: [], total: 0 };
      setPage(result);
      const term = q.search.trim().toLowerCase();
      if (!term) return { rows: result.rows, total: result.total };
      const rows = result.rows.filter((row) => searchText(row).includes(term));
      return { rows, total: rows.length };
    },
    [client, range.start, range.end, numbers.from, numbers.to]
  );
  return { fetchRows, page };
}
