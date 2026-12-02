import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { fireAndForget, logs } from '@duncit/logs';
import { DEFAULT_HOST_POD_FILTERS, HOST_POD_PAGE_SIZE, hostPodTableFilters, type HostPodFilters, type HostPodTab } from '@duncit/utils';
import { useDebouncedValue } from '@duncit/ui';
import { MWEB_HOST_POD_COUNTS, MWEB_HOST_PODS_PAGE, type HostPodCounts, type HostPodsPageRow } from './queries';

interface PodsPage {
  myHostPodsTable: { total: number; page: number; page_size: number; rows: HostPodsPageRow[] };
}

/**
 * One tab of a Host Studio pod page: its rows (searchable, "Show more" for the
 * next page), the server's total, and every tab's count. Asks the server the
 * same question the Partner app and native ask (@duncit/utils HOST_POD_TABS).
 */
export function useHostPodsTab(tab: HostPodTab) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<HostPodFilters>(DEFAULT_HOST_POD_FILTERS);
  const tableFilters = hostPodTableFilters(filters);
  const term = useDebouncedValue(search.trim(), 300);
  const variables = {
    statuses: [...tab.statuses],
    lifecycle: tab.lifecycle,
    query: {
      page: 1,
      page_size: HOST_POD_PAGE_SIZE,
      ...(term ? { search: term } : {}),
      ...(tableFilters.length ? { filters: tableFilters } : {}),
    },
  };
  const { data, loading, error, refetch, fetchMore } = useQuery<PodsPage>(MWEB_HOST_PODS_PAGE, {
    variables,
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const counts = useQuery<HostPodCounts>(MWEB_HOST_POD_COUNTS, { fetchPolicy: 'cache-and-network' });
  const table = data?.myHostPodsTable;
  const rows = table?.rows ?? [];
  const total = table?.total ?? 0;

  const showMore = () => {
    if (!table || rows.length >= total) return;
    fireAndForget(
      fetchMore({
        variables: { ...variables, query: { ...variables.query, page: Math.floor(rows.length / HOST_POD_PAGE_SIZE) + 1 } },
        updateQuery: (shown, { fetchMoreResult }) => ({
          myHostPodsTable: {
            ...fetchMoreResult.myHostPodsTable,
            rows: [...shown.myHostPodsTable.rows, ...fetchMoreResult.myHostPodsTable.rows],
          },
        }),
      }),
      logs.mWeb,
      'useHostPodsTab',
      'showMore',
    );
  };

  /** After an action (edit, cancel, resubmit): the rows and every count re-read. */
  const reload = () => {
    fireAndForget(refetch(), logs.mWeb, 'useHostPodsTab', 'refetch');
    fireAndForget(counts.refetch(), logs.mWeb, 'useHostPodsTab', 'refetchCounts');
  };

  return {
    search,
    setSearch,
    filters,
    setFilters,
    rows,
    total,
    loading: loading && !data,
    errorMessage: error?.message,
    hasMore: rows.length < total,
    showMore,
    reload,
    counts: counts.data ?? null,
  };
}
