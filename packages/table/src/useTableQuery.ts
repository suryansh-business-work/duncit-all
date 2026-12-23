import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from './i18n';
import { SEARCH_DEBOUNCE_DEFAULT_MS } from './search/searchSettings';
import type { TableFetch, TableFilterValue, TableQueryState, TableSortDir } from './types';

export interface UseTableQueryOptions<T> {
  /** How long typing must pause before the search applies. Default {@link SEARCH_DEBOUNCE_DEFAULT_MS}. */
  searchDebounceMs?: number;
  /** Typing never applies the search; only {@link UseTableQueryResult.submitSearch} does. */
  searchOnSubmit?: boolean;
  /** Memoise it: a new identity means a new data source and refetches from page 1. */
  fetchRows: TableFetch<T>;
  defaultSort?: { field: string; dir: TableSortDir };
  defaultPageSize?: number;
  /**
   * Page-level filters owned by controls OUTSIDE the table (tabs, selects, URL
   * params). Compared by value: a change resets the page to 1 and refetches.
   * They are appended to the fetch query's filters but never shown as chips.
   */
  externalFilters?: ReadonlyArray<TableFilterValue>;
  /** Row identity, so {@link UseTableQueryResult.updateRow} can find its row. */
  getRowId?: (row: T) => string;
}

export interface UseTableQueryResult<T> {
  rows: T[];
  total: number;
  loading: boolean;
  error: string | null;
  query: TableQueryState;
  /**
   * What the last fetch actually asked for: {@link UseTableQueryResult.query}
   * plus the pinned external filters.
   *
   * `query` stays external-free so the toolbar only chips the user's own
   * filters — but anything acting on the SET rather than on the loaded rows
   * needs the pinned ones too, or a per-level table would hand out a scope
   * covering every level.
   */
  appliedQuery: TableQueryState;
  searchInput: string;
  setSearchInput: (value: string) => void;
  /** Apply what is typed now, without waiting for the pause. */
  submitSearch: () => void;
  /** Empty the box and drop the applied search at once. */
  clearSearch: () => void;
  /**
   * Apply an interpreted search: the keyword that is left and the filters it
   * became. What is typed stays in the box as the words the person wrote.
   */
  applySearchResult: (keyword: string, filters: TableFilterValue[]) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  setSort: (field: string | null, dir: TableSortDir) => void;
  setFilters: (filters: TableFilterValue[]) => void;
  refetch: () => void;
  /**
   * Replace ONE row in place, by id.
   *
   * For the common case where an action already knows the answer: a mutation
   * that returns the updated entity has said everything a refetch would go and
   * ask for. Putting it straight into the row skips the round-trip, and because
   * only that row's object identity changes, AG Grid repaints that row alone —
   * every other row, the scroll position and the open page are untouched.
   *
   * A row that is not on the current page is ignored: it is not on screen, and
   * inventing it would put a row in front of the reader that the query it is
   * looking at never returned.
   */
  updateRow: (row: T) => void;
}

/**
 * Server-driven table state machine: raw search input debounced (800 ms unless the table's
 * search settings say otherwise, or never when it only searches on submit) into the applied
 * query, 1-based page that resets whenever search/filters/pageSize/sort change, and fetch
 * orchestration with a monotonic sequence guard so stale responses are dropped.
 */
export function useTableQuery<T>(options: UseTableQueryOptions<T>): UseTableQueryResult<T> {
  const { fetchRows, defaultSort, defaultPageSize, getRowId } = options;
  const debounceMs = options.searchDebounceMs ?? SEARCH_DEBOUNCE_DEFAULT_MS;
  const searchOnSubmit = options.searchOnSubmit === true;
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [pageState, setPageState] = useState(1);
  const [pageSizeState, setPageSizeState] = useState(defaultPageSize ?? 25);
  const [sortBy, setSortBy] = useState<string | null>(defaultSort?.field ?? null);
  const [sortDir, setSortDir] = useState<TableSortDir>(defaultSort?.dir ?? 'asc');
  const [filtersState, setFiltersState] = useState<TableFilterValue[]>([]);
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // External filters are compared by VALUE (callers rebuild the array every render);
  // a change resets paging synchronously (derived-state pattern) so the fetch
  // effect below runs exactly once with the new filters + page 1.
  const externalKey = JSON.stringify(options.externalFilters ?? []);
  const [prevExternalKey, setPrevExternalKey] = useState(externalKey);
  if (prevExternalKey !== externalKey) {
    setPrevExternalKey(externalKey);
    setPageState(1);
  }
  const externalFilters = useMemo(
    () => JSON.parse(externalKey) as TableFilterValue[],
    [externalKey],
  );

  // A new `fetchRows` is a new data source: a tab, a select or a route param the
  // page's fetch closes over has changed (the deps of `useApolloTableFetch`, a
  // `useMemo` over loaded rows). The rows on screen answer the old source, so
  // the page goes back to 1 and the fetch effect below runs again — the same
  // contract `externalFilters` has. This is why callers memoise `fetchRows`;
  // reading it through a ref instead left every tab-driven table showing the
  // previous tab's rows until something else nudged it.
  const [prevFetchRows, setPrevFetchRows] = useState(() => fetchRows);
  if (prevFetchRows !== fetchRows) {
    setPrevFetchRows(() => fetchRows);
    setPageState(1);
  }

  const seqRef = useRef(0);
  // Read through a ref: a translator that changes identity when the catalogue
  // lands must not re-run the fetch.
  const { t } = useTranslation();
  const tRef = useRef(t);
  tRef.current = t;
  const appliedSearchRef = useRef('');

  // `typed` is what sits in the box; `applied` is what the query searches for. They differ
  // only after an interpreted search, where the box keeps the person's words.
  const applySearch = useCallback((typed: string, applied: string, filters?: TableFilterValue[]) => {
    appliedSearchRef.current = typed;
    setSearch(applied);
    if (filters) setFiltersState(filters);
    setPageState(1);
  }, []);

  // Debounce the raw input into the applied search; cleared on change/unmount. A table that
  // searches on submit never does this: typing waits for Enter or the search icon.
  useEffect(() => {
    if (searchOnSubmit || searchInput === appliedSearchRef.current) return undefined;
    const timer = globalThis.setTimeout(() => {
      // An interpreted search may have applied these very words while the timer ran.
      if (searchInput !== appliedSearchRef.current) applySearch(searchInput, searchInput);
    }, debounceMs);
    return () => globalThis.clearTimeout(timer);
  }, [searchInput, searchOnSubmit, debounceMs, applySearch]);

  const submitSearch = useCallback(() => {
    if (searchInput !== appliedSearchRef.current) applySearch(searchInput, searchInput);
  }, [searchInput, applySearch]);

  const clearSearch = useCallback(() => {
    setSearchInput('');
    applySearch('', '');
  }, [applySearch]);

  const applySearchResult = useCallback(
    (keyword: string, filters: TableFilterValue[]) => applySearch(searchInput, keyword, filters),
    [searchInput, applySearch],
  );

  const query = useMemo<TableQueryState>(
    () => ({
      search,
      page: pageState,
      pageSize: pageSizeState,
      sortBy,
      sortDir,
      filters: filtersState,
    }),
    [search, pageState, pageSizeState, sortBy, sortDir, filtersState],
  );

  // What fetchRows actually receives: the visible query plus the pinned external
  // filters. `query` itself stays external-free so toolbar chips only show the
  // user's own filters.
  const fetchQuery = useMemo<TableQueryState>(() => {
    if (!externalFilters.length) return query;
    return { ...query, filters: [...query.filters, ...externalFilters] };
  }, [query, externalFilters]);

  useEffect(() => {
    seqRef.current += 1;
    const seq = seqRef.current;
    setLoading(true);
    setError(null);
    fetchRows(fetchQuery)
      .then((result) => {
        if (seq !== seqRef.current) return; // stale response — drop it
        // An empty page that is not an empty table means the rows under us went
        // away — a bulk delete on the last page, or someone else's. Go back to
        // page one and let the effect run again rather than committing a view
        // that reads "No rows" over a pager saying "26–25 of 25".
        if (result.rows.length === 0 && result.total > 0 && fetchQuery.page > 1) {
          setTotal(result.total);
          setPageState(1);
          return;
        }
        setRows(result.rows);
        setTotal(result.total);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (seq !== seqRef.current) return;
        setError(err instanceof Error ? err.message : tRef.current('shell.table.loadFailed'));
        setLoading(false);
      });
  }, [fetchRows, fetchQuery, reloadTick]);

  const setPage = useCallback((next: number) => {
    setPageState(next);
  }, []);

  const setPageSize = useCallback((size: number) => {
    setPageSizeState(size);
    setPageState(1);
  }, []);

  const setSort = useCallback((field: string | null, dir: TableSortDir) => {
    setSortBy(field);
    setSortDir(dir);
    setPageState(1);
  }, []);

  const setFilters = useCallback((next: TableFilterValue[]) => {
    setFiltersState(next);
    setPageState(1);
  }, []);

  const refetch = useCallback(() => {
    setReloadTick((tick) => tick + 1);
  }, []);

  // Read through a ref so updateRow stays referentially stable — it is handed
  // to parents through a ref of their own, and a changing identity there would
  // re-run their effects on every render.
  const rowIdRef = useRef(getRowId);
  rowIdRef.current = getRowId;

  const updateRow = useCallback((next: T) => {
    const identify = rowIdRef.current;
    if (!identify) return;
    const id = identify(next);
    setRows((prev) => {
      const index = prev.findIndex((row) => identify(row) === id);
      if (index === -1) return prev;
      const out = [...prev];
      out[index] = next;
      return out;
    });
  }, []);

  return {
    rows,
    total,
    loading,
    error,
    query,
    appliedQuery: fetchQuery,
    searchInput,
    setSearchInput,
    submitSearch,
    clearSearch,
    applySearchResult,
    setPage,
    setPageSize,
    setSort,
    setFilters,
    refetch,
    updateRow,
  };
}
