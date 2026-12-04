import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { EventRequestStatus, TableSortDir } from '@/generated/graphql/graphql';
import {
  HostEventRequestCountsDocument,
  HostEventRequestsDocument,
  UpdateEventRequestStatusDocument,
} from '@/graphql/host-event-requests';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

export type HostEventRequestRow = ResultOf<
  typeof HostEventRequestsDocument
>['myReceivedEventRequestsTable']['rows'][number];
export type HostEventRequestCounts = ResultOf<
  typeof HostEventRequestCountsDocument
>['myReceivedEventRequestCounts'];

/** One page of requests; "Load more" asks for the next. */
const PAGE_SIZE = 20;

/** What the host may close a request as by hand. */
export type HostRequestClose = EventRequestStatus.Fulfilled | EventRequestStatus.Dismissed;

/**
 * Event requests members sent the signed-in host, newest first (the Partner
 * table's default sort), filtered by `search`, with every status's count —
 * one aliased read, so the tiles always reconcile — and Mark fulfilled /
 * Dismiss. A close re-reads the list and the counts rather than patching a row.
 */
export function useHostEventRequests(search: string) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<HostEventRequestRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [counts, setCounts] = useState<HostEventRequestCounts | null>(null);
  const [countsFailed, setCountsFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const term = search.trim();

  const loadCounts = useCallback(async () => {
    try {
      const data = await graphqlRequest(HostEventRequestCountsDocument, undefined, { auth: true });
      setCounts(data.myReceivedEventRequestCounts);
      setCountsFailed(false);
    } catch (e) {
      logs.mobileApp.warn('hostEventRequests', 'counts', { error: e });
      setCountsFailed(true);
    }
  }, []);

  const load = useCallback(async () => {
    const [data] = await Promise.all([
      graphqlRequest(
        HostEventRequestsDocument,
        {
          query: {
            page: 1,
            page_size: PAGE_SIZE * pages,
            sort_by: 'created_at',
            sort_dir: TableSortDir.Desc,
            search: term || undefined,
          },
        },
        { auth: true },
      ),
      loadCounts(),
    ]);
    setRows(data.myReceivedEventRequestsTable.rows);
    setTotal(data.myReceivedEventRequestsTable.total);
    setError(null);
  }, [pages, term, loadCounts]);

  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (e) => setError(toErrorMessage(e, t('availability.eventInbox.loadFailed'))),
  });

  const close = useCallback(
    async (row: HostEventRequestRow, status: HostRequestClose) => {
      setBusyId(row.id);
      setFeedback(null);
      try {
        await graphqlRequest(
          UpdateEventRequestStatusDocument,
          { id: row.id, status },
          { auth: true },
        );
        setFeedback({ ok: true, text: t('publicPage.eventRequests.updated') });
        await load();
      } catch (e) {
        logs.mobileApp.error('hostEventRequests', 'update', {
          error: e,
          request_id: row.id,
          status,
        });
        setFeedback({ ok: false, text: t('publicPage.eventRequests.updateFailed') });
      } finally {
        setBusyId(null);
      }
    },
    [load, t],
  );

  return {
    rows,
    hasMore: rows.length < total,
    loadMore: () => setPages((value) => value + 1),
    counts,
    countsFailed,
    isLoading,
    error,
    refetch,
    busyId,
    feedback,
    clearFeedback: () => setFeedback(null),
    close,
  };
}
