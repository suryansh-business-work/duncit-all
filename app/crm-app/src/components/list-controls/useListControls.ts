import { useCallback, useState } from 'react';
import type { TableFilterValue } from '@duncit/utils';

import { toListQueryInput, type ListSort } from './listFields';

const NO_FILTERS: readonly TableFilterValue[] = [];

/**
 * A list's search, order and filters, and the query they make. `toQuery`
 * changes only when one of them does, so a page fetch memoised on it re-reads
 * the list from the top.
 */
export function useListControls(defaultSort: ListSort | null = null) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<ListSort | null>(defaultSort);
  const [filters, setFilters] = useState(NO_FILTERS);

  const toQuery = useCallback(
    (page: number, pageSize: number, pinned?: readonly TableFilterValue[]) =>
      toListQueryInput({ search, sort, filters }, page, pageSize, pinned),
    [search, sort, filters],
  );

  return { search, setSearch, sort, setSort, filters, setFilters, toQuery };
}

export type ListControlsState = ReturnType<typeof useListControls>;
