import { useCallback } from 'react';
import { useQuery } from '@apollo/client/react';
import type { AppBuildApp, AppBuildPlatform } from '../queries';
import { MOBILE_STORE_PRESENCE } from './queries';

/**
 * One app's store presence on one platform. Read on mount and kept by Apollo;
 * `refresh` asks the server to read the store again rather than its five-minute copy.
 */
export function useStorePresence(app: AppBuildApp, platform: AppBuildPlatform) {
  const { data, loading, error, refetch } = useQuery(MOBILE_STORE_PRESENCE, {
    variables: { app, platform },
    fetchPolicy: 'cache-and-network',
  });
  const refresh = useCallback(() => refetch({ app, platform, refresh: true }), [refetch, app, platform]);
  return { presence: data?.mobileStorePresence ?? null, loading, error, refresh };
}
