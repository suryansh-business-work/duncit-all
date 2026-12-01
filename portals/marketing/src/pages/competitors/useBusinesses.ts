import { useCallback } from 'react';
import { useQuery } from '@apollo/client/react';
import { useSearchParams } from 'react-router';
import { COMPETITOR_BUSINESSES } from './queries';
import { BUSINESS_PARAM } from './paths';
import { usePolling } from './usePolling';
import type { Business } from './types';

const NO_BUSINESSES: readonly Business[] = [];

export interface BusinessesState {
  businesses: readonly Business[];
  /** The one the page shows: the URL's, else the first active one; null when there is none. */
  business: Business | null;
  choose: (id: string) => void;
  loading: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
}

/**
 * Duncit's businesses and the one a page is on. The choice is kept in the URL, so
 * a link or a reload opens the same business; a read or a comparison that is under
 * way is asked about again until it ends.
 */
export function useBusinesses(): BusinessesState {
  const [params, setParams] = useSearchParams();
  const { data, loading, error, refetch, startPolling, stopPolling } = useQuery<{ competitorBusinesses: Business[] }>(COMPETITOR_BUSINESSES, { fetchPolicy: 'cache-and-network' });
  const businesses = data?.competitorBusinesses ?? NO_BUSINESSES;
  const asked = params.get(BUSINESS_PARAM);
  const business = businesses.find(({ id }) => id === asked) ?? businesses.find(({ is_active }) => is_active) ?? businesses[0] ?? null;
  usePolling(
    businesses.some(({ syncing, comparing }) => syncing || comparing),
    startPolling,
    stopPolling,
  );

  const choose = useCallback(
    (id: string) => {
      const next = new URLSearchParams(params);
      next.set(BUSINESS_PARAM, id);
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  return { businesses, business, choose, loading: loading && !data, error, refetch };
}
