import { useCallback } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { CLICKSTREAM_CONFIG, type ClickstreamConfig } from './queries';

/**
 * The configuration every Configuration tab reads, and `apply`, which puts the
 * configuration a change answered with in its place — so every tab shows the
 * new version (and sends it as `expected_version`) without reading it again.
 */
export function useClickstreamConfig() {
  const client = useApolloClient();
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_CONFIG);
  const apply = useCallback(
    (config: ClickstreamConfig | undefined) => {
      if (config) client.writeQuery({ query: CLICKSTREAM_CONFIG, data: { getClickstreamConfig: config } });
    },
    [client]
  );
  return { config: data?.getClickstreamConfig, loading, error, refetch, apply };
}
