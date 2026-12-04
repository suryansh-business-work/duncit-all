import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { useTranslation } from '../../i18n/useTranslation';
import {
  HOST_EVENT_REQUESTS,
  HOST_EVENT_REQUEST_COUNTS,
  UPDATE_EVENT_REQUEST_STATUS,
  type HostEventRequestRow,
  type HostRequestClose,
} from './queries';

/** One page of requests; "Load more" asks for the next. */
const PAGE_SIZE = 20;

/**
 * Event requests members sent the signed-in host, newest first, filtered by
 * `search`, with every status's count, and Mark fulfilled / Dismiss. A close
 * re-reads the list and the counts rather than patching a row. Native twin:
 * hooks/useHostEventRequests.
 */
export function useHostEventRequests(search: string) {
  const { t } = useTranslation();
  const [pages, setPages] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const term = search.trim();
  const list = useQuery(HOST_EVENT_REQUESTS, {
    variables: { query: { page: 1, page_size: PAGE_SIZE * pages, sort_by: 'created_at', sort_dir: 'desc', search: term || undefined } },
    fetchPolicy: 'cache-and-network',
  });
  const counts = useQuery(HOST_EVENT_REQUEST_COUNTS, { fetchPolicy: 'cache-and-network' });
  const [update] = useMutation(UPDATE_EVENT_REQUEST_STATUS);
  const table = list.data?.myReceivedEventRequestsTable;
  const rows = table?.rows ?? [];

  const close = async (row: HostEventRequestRow, status: HostRequestClose) => {
    setBusyId(row.id);
    setFeedback(null);
    try {
      await update({ variables: { id: row.id, status } });
      setFeedback({ ok: true, text: t('publicPage.eventRequests.updated') });
      await Promise.all([list.refetch(), counts.refetch()]);
    } catch (error) {
      logs.mWeb.error('HostEventRequests', 'update', { error, request_id: row.id, status });
      setFeedback({ ok: false, text: t('publicPage.eventRequests.updateFailed') });
    } finally {
      setBusyId(null);
    }
  };

  return {
    rows,
    hasMore: rows.length < (table?.total ?? 0),
    loadMore: () => setPages((value) => value + 1),
    counts: counts.data?.myReceivedEventRequestCounts ?? null,
    countsFailed: Boolean(counts.error),
    loading: list.loading && !list.data,
    error: list.error,
    refetch: () => Promise.all([list.refetch(), counts.refetch()]),
    busyId,
    feedback,
    clearFeedback: () => setFeedback(null),
    close,
  };
}
