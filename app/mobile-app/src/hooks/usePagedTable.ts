import { useCallback, useState } from 'react';
import { BRAND_ORDERS_PAGE_SIZE, brandOrdersPageCount } from '@duncit/utils';

import { TableSortDir, type TableQueryInput } from '@/generated/graphql/graphql';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

/** One page of a shared-table-engine query, as the server answers it. */
export interface TablePage<Row> {
  rows: Row[];
  total: number;
  page_size: number;
}

interface Options<Row> {
  /** Asks the server for one page. */
  fetchPage: (query: TableQueryInput) => Promise<TablePage<Row>>;
  /** The column the list is sorted on, newest first (what the Partner table opens on). */
  sortBy: string;
  /** Shown when a load fails without a message of its own. */
  loadFailed: string;
}

/**
 * A Partner-app table on a phone: one page at a time, newest first, with the
 * table's search. A new search goes back to page one, and a failed load keeps
 * the rows already shown. `fetchPage` must be wrapped in `useCallback` on the
 * caller's own keys (a brand filter, say) — a new one reloads from page one.
 */
export function usePagedTable<Row>({ fetchPage, sortBy, loadFailed }: Options<Row>) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Row[]>([]);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebouncedValue(search.trim());
  const [searched, setSearched] = useState(debounced);
  const [fetcher, setFetcher] = useState(() => fetchPage);
  if (searched !== debounced || fetcher !== fetchPage) {
    setSearched(debounced);
    setFetcher(() => fetchPage);
    setPage(1);
  }

  const load = useCallback(async () => {
    const result = await fetchPage({
      page,
      page_size: BRAND_ORDERS_PAGE_SIZE,
      sort_by: sortBy,
      sort_dir: TableSortDir.Desc,
      ...(debounced ? { search: debounced } : {}),
    });
    setRows(result.rows);
    setPages(brandOrdersPageCount(result.total, result.page_size));
    setError(null);
  }, [fetchPage, page, sortBy, debounced]);
  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (err) => setError(toErrorMessage(err, loadFailed)),
  });

  return {
    rows,
    page,
    pages,
    search,
    searching: !!debounced,
    isLoading,
    error,
    setSearch,
    setPage,
    /** Puts one row back as the server now has it (an action answered with it). */
    replaceRow: (match: (row: Row) => boolean, next: Row) =>
      setRows((current) => current.map((row) => (match(row) ? next : row))),
    /** The same read as a promise, for a screen that reloads when it regains focus. */
    refetch,
    reload: () => {
      // A failed reload lands in `error` through onError; this only hands the promise off.
      fireAndForget(refetch());
    },
  };
}
