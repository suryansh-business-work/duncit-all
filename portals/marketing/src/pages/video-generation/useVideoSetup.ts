import { useQuery } from '@apollo/client/react';
import { VIDEO_SETUP, type VideoSetup } from './queries';

/** How often the paired computer is read again: the bridge reports more often than this. */
export const SETUP_POLL_MS = 5000;

/** Whether this person can generate, on what, with which models; kept current while the page is open. */
export function useVideoSetup() {
  const { data, loading, error } = useQuery<{ videoGenSetup: VideoSetup }>(VIDEO_SETUP, {
    fetchPolicy: 'cache-and-network',
    pollInterval: SETUP_POLL_MS,
  });
  return { setup: data?.videoGenSetup ?? null, loading: loading && !data, error: data ? undefined : error };
}
