import { useEffect, useRef } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { APP_DOWNLOADS_QUERIES, DOWNLOAD_STATUS, type DownloadStoreIntegration } from './queries';

/** How often the health is re-read while a sync runs. */
export const DOWNLOAD_POLL_MS = 5_000;

export const anySyncing = (stores: readonly DownloadStoreIntegration[]) => stores.some((store) => store.status === 'SYNCING');

/**
 * Both stores' health and the observed tracking, kept fresh while a sync or a
 * backfill runs: polled every few seconds until no store is syncing, and the
 * moment the last one finishes every number on the page is read again.
 */
export function useDownloadStatus() {
  const client = useApolloClient();
  const { data, loading, error, refetch, startPolling, stopPolling } = useQuery(DOWNLOAD_STATUS, {
    fetchPolicy: 'cache-and-network',
  });
  const status = data?.getAppStoreIntegrationStatus ?? null;
  const syncing = anySyncing(status?.stores ?? []);
  const wasSyncing = useRef(false);

  useEffect(() => {
    if (syncing) startPolling(DOWNLOAD_POLL_MS);
    else stopPolling();
    if (wasSyncing.current && !syncing) {
      client.refetchQueries({ include: APP_DOWNLOADS_QUERIES }).catch(() => undefined);
    }
    wasSyncing.current = syncing;
    return stopPolling;
  }, [syncing, startPolling, stopPolling, client]);

  return { status, syncing, loading: loading && !data, error, refetch };
}
