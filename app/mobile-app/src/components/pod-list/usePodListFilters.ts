import { useState } from 'react';

import {
  DEFAULT_HOME_FILTERS,
  activeFilterCount,
  type HomeFilters,
  type SortBy,
} from '@/utils/home-filters';

/**
 * Category + price/date/sort state for the full pod lists (Happening Nearby,
 * Previous Pods). The same shape Home keeps, so both screens hand it straight
 * to `useHomeFeed` and to the same filter sheet — no second filtering rule.
 */
export function usePodListFilters(defaultSort: SortBy = DEFAULT_HOME_FILTERS.sort) {
  const defaults = { ...DEFAULT_HOME_FILTERS, sort: defaultSort };
  const [categoryId, setCategoryId] = useState('');
  const [filters, setFilters] = useState<HomeFilters>(defaults);
  const [open, setOpen] = useState(false);

  const reset = () => {
    setFilters(defaults);
    setCategoryId('');
  };

  return {
    categoryId,
    setCategoryId,
    filters,
    setFilters,
    open,
    setOpen,
    reset,
    count: activeFilterCount(filters, categoryId, defaultSort),
  };
}
