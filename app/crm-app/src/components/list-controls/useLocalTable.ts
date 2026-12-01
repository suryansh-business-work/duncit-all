import { useMemo, useState } from 'react';
import { queryTableRows, type TableColumnType } from '@duncit/utils';

import type { ListField, ListSort } from './listFields';
import { useListControls } from './useListControls';

/** The rows one step shows — the portal's page size for tables over rows in hand. */
export const LOCAL_PAGE_SIZE = 10;

/**
 * Rows the answer already holds, searched, filtered and sorted in memory with
 * the rules the portal's grid uses, shown a page at a time.
 */
export function useLocalTable<Row>(
  rows: readonly Row[],
  fields: readonly ListField[],
  searchOf: (row: Row) => string,
  defaultSort: ListSort | null = null,
) {
  const controls = useListControls(defaultSort);
  const [pages, setPages] = useState(1);
  const { search, sort, filters } = controls;
  const matched = useMemo(() => {
    const typeOf = (name: string): TableColumnType =>
      fields.find((field) => field.field === name)?.type ?? 'text';
    const query = {
      search,
      sortBy: sort?.field ?? null,
      sortDir: sort?.dir ?? ('asc' as const),
      filters,
    };
    return queryTableRows(rows, query, searchOf, typeOf);
  }, [rows, fields, searchOf, search, sort, filters]);
  const visible = matched.slice(0, pages * LOCAL_PAGE_SIZE);
  return {
    controls,
    /** Every match, in order. */
    matched,
    /** The matches shown so far. */
    rows: visible,
    hasMore: visible.length < matched.length,
    showMore: () => setPages((count) => count + 1),
  };
}
