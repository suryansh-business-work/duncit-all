import { useCallback, useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';
import {
  DEFAULT_HOST_POD_FILTERS,
  HOST_POD_PAGE_SIZE,
  hostPodTableFilters,
  type HostPodFilters,
  type HostPodLifecycle,
  type HostPodTab,
  type PodRowStatus as SharedPodRowStatus,
} from '@duncit/utils';

import { PodLifecycle, PodRowStatus, TableFilterOp } from '@/generated/graphql/graphql';
import { HostPodCountsDocument, HostPodsPageDocument } from '@/graphql/host-pods-pages';
import { useRefreshRegistration } from '@/components/PullToRefresh';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { graphqlRequest } from '@/services/graphql.client';

export type HostPodsPageRow = ResultOf<
  typeof HostPodsPageDocument
>['myHostPodsTable']['rows'][number];
export type HostPodCounts = ResultOf<typeof HostPodCountsDocument>;

/** The shared tab definitions, in the generated client's enums. */
const STATUS: Readonly<Record<SharedPodRowStatus, PodRowStatus>> = {
  ACTIVE: PodRowStatus.Active,
  DRAFT: PodRowStatus.Draft,
  AWAITING_VENUE: PodRowStatus.AwaitingVenue,
  VENUE_REJECTED: PodRowStatus.VenueRejected,
  COMPLETED: PodRowStatus.Completed,
  CANCELLED: PodRowStatus.Cancelled,
};
const LIFECYCLE: Readonly<Record<HostPodLifecycle, PodLifecycle>> = {
  UPCOMING: PodLifecycle.Upcoming,
  ONGOING: PodLifecycle.Ongoing,
  COMPLETED: PodLifecycle.Completed,
  CANCELLED: PodLifecycle.Cancelled,
};
const OP: Readonly<Record<'eq' | 'ne', TableFilterOp>> = {
  eq: TableFilterOp.Eq,
  ne: TableFilterOp.Ne,
};

/**
 * One tab of a Host Studio pod page: its rows (searchable and filterable on the
 * server, "Show more" for the next page), the server's total and every tab's
 * count — the same questions mWeb and the Partner app ask (HOST_POD_TABS).
 */
export function useHostPodsTab(tab: HostPodTab) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<HostPodFilters>(DEFAULT_HOST_POD_FILTERS);
  const term = useDebouncedValue(search.trim(), 300);
  const [rows, setRows] = useState<HostPodsPageRow[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<HostPodCounts | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const fetchPage = useCallback(
    (page: number) =>
      graphqlRequest(
        HostPodsPageDocument,
        {
          statuses: tab.statuses.map((status) => STATUS[status]),
          lifecycle: tab.lifecycle ? LIFECYCLE[tab.lifecycle] : null,
          query: {
            page,
            page_size: HOST_POD_PAGE_SIZE,
            ...(term ? { search: term } : {}),
            filters: hostPodTableFilters(filters).map((filter) => ({
              field: filter.field,
              op: OP[filter.op],
              value: filter.value,
            })),
          },
        },
        { auth: true },
      ),
    [tab, term, filters],
  );

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [res, tabCounts] = await Promise.all([
        fetchPage(1),
        graphqlRequest(HostPodCountsDocument, undefined, { auth: true }),
      ]);
      setRows(res.myHostPodsTable.rows);
      setTotal(res.myHostPodsTable.total);
      setCounts(tabCounts);
    } catch (error) {
      logs.mobileApp.warn('useHostPodsTab', 'load', { error });
      setFailed(true);
    }
  }, [fetchPage]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    load().finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [load]);

  useRefreshRegistration(load);

  const showMore = useCallback(async () => {
    if (rows.length >= total) return;
    try {
      const res = await fetchPage(Math.floor(rows.length / HOST_POD_PAGE_SIZE) + 1);
      setRows((shown) => [...shown, ...res.myHostPodsTable.rows]);
    } catch (error) {
      logs.mobileApp.warn('useHostPodsTab', 'showMore', { error });
      setFailed(true);
    }
  }, [rows.length, total, fetchPage]);

  return {
    search,
    setSearch,
    filters,
    setFilters,
    rows,
    total,
    counts,
    isLoading,
    failed,
    hasMore: rows.length < total,
    showMore,
    reload: load,
  };
}
