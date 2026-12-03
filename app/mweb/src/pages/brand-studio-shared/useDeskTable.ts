import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { fireAndForget, logs } from '@duncit/logs';
import type { OperationVariables, TypedDocumentNode } from '@apollo/client';
import { BRAND_ORDERS_PAGE_SIZE, brandOrdersPageCount } from '@duncit/utils';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';

/** One page of a shared-table-engine query, as the server answers it. */
export interface DeskPage<Row> {
  rows: Row[];
  total: number;
  page_size: number;
}

/** The `TableQueryInput` a desk sends: one page, newest first, with the table's search. */
export interface DeskTableQuery {
  page: number;
  page_size: number;
  sort_by: string;
  sort_dir: 'desc';
  search?: string;
}

interface Options<Row, Data, Vars> {
  document: TypedDocumentNode<Data, Vars>;
  /** Where the page sits in the answer. */
  pageOf: (data: Data) => DeskPage<Row>;
  /** The column the list is sorted on, newest first (what the Partner table opens on). */
  sortBy: string;
  /** Variables beside `query` — a brand filter, say. A change goes back to page one. */
  extra?: Omit<Vars, 'query'>;
}

/**
 * A Partner-app table on the phone: one page at a time, newest first, with the
 * table's search. A new search (or filter) goes back to page one, and a failed
 * re-read keeps the rows already shown. Native twin: hooks/usePagedTable.
 */
export function useDeskTable<Row, Data, Vars extends OperationVariables>({
  document,
  pageOf,
  sortBy,
  extra,
}: Options<Row, Data, Vars>) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebouncedValue(search.trim());
  const filterKey = JSON.stringify([debounced, extra ?? null]);
  const [seenKey, setSeenKey] = useState(filterKey);
  if (seenKey !== filterKey) {
    setSeenKey(filterKey);
    setPage(1);
  }
  const query: DeskTableQuery = {
    page,
    page_size: BRAND_ORDERS_PAGE_SIZE,
    sort_by: sortBy,
    sort_dir: 'desc',
    ...(debounced ? { search: debounced } : {}),
  };
  const result = useQuery(document, {
    variables: { ...extra, query } as unknown as Vars,
    fetchPolicy: 'cache-and-network',
  });
  const table = result.data ? pageOf(result.data) : null;

  return {
    rows: table?.rows ?? [],
    page,
    pages: table ? brandOrdersPageCount(table.total, table.page_size) : 1,
    search,
    setSearch,
    setPage,
    loading: result.loading && !table,
    /** Only a failure with nothing on screen is shown; a failed re-read keeps the rows. */
    error: table ? undefined : result.error,
    retry: () => fireAndForget(result.refetch(), logs.mWeb, 'BrandStudio', 'useDeskTable'),
  };
}
