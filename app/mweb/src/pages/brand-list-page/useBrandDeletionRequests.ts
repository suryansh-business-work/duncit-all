import { useCallback, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { fireAndForget, logs } from '@duncit/logs';
import { MY_CATALOG_DELETION_REQUESTS, type DeletionRequestRow } from './queries';

const OPEN_STATUSES: ReadonlySet<string> = new Set(['PENDING', 'APPROVED']);

/**
 * The partner's open brand deletion requests, one per brand (the first the
 * server lists wins). Native twin: hooks/useBrandDeletionRequests.
 */
export function useBrandDeletionRequests() {
  const { data, error, refetch } = useQuery(MY_CATALOG_DELETION_REQUESTS, {
    variables: { brandId: null },
    fetchPolicy: 'cache-and-network',
  });

  const open = useMemo(() => {
    const byBrand = new Map<string, DeletionRequestRow>();
    for (const request of data?.myCatalogDeletionRequests ?? []) {
      if (request.kind === 'BRAND' && OPEN_STATUSES.has(request.status) && !byBrand.has(request.brand_id)) {
        byBrand.set(request.brand_id, request);
      }
    }
    return byBrand;
  }, [data]);

  return {
    openFor: useCallback((brandId: string) => open.get(brandId) ?? null, [open]),
    error,
    reload: () => fireAndForget(refetch(), logs.mWeb, 'BrandListPage', 'useBrandDeletionRequests'),
  };
}
