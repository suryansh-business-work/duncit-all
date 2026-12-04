import { useCallback, useMemo, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { CatalogDeletionKind, CatalogDeletionStatus } from '@/generated/graphql/graphql';
import { MyCatalogDeletionRequestsDocument } from '@/graphql/catalog-deletion';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

export type DeletionRequestRow = ResultOf<
  typeof MyCatalogDeletionRequestsDocument
>['myCatalogDeletionRequests'][number];

/** A request still in play — the brand is off sale until it completes, is rejected or withdrawn. */
const OPEN_STATUSES: ReadonlySet<CatalogDeletionStatus> = new Set([
  CatalogDeletionStatus.Pending,
  CatalogDeletionStatus.Approved,
]);

/**
 * The partner's open brand deletion requests, looked up by brand. A failed
 * lookup is reported through `onError`; the list still works without it (the
 * row then offers Delete, which the server refuses while a request is open).
 * RN twin of the Partner app's useDeletionRequests.
 */
export function useBrandDeletionRequests(onError: (error: unknown) => void) {
  const [requests, setRequests] = useState<DeletionRequestRow[]>([]);
  const load = useCallback(async () => {
    const data = await graphqlRequest(
      MyCatalogDeletionRequestsDocument,
      { brandId: null },
      { auth: true },
    );
    setRequests(data.myCatalogDeletionRequests);
  }, []);
  const { refetch } = useReloadableQuery(load, { onError });

  const open = useMemo(() => {
    const byBrand = new Map<string, DeletionRequestRow>();
    for (const request of requests) {
      if (
        request.kind === CatalogDeletionKind.Brand &&
        OPEN_STATUSES.has(request.status) &&
        !byBrand.has(request.brand_id)
      ) {
        byBrand.set(request.brand_id, request);
      }
    }
    return byBrand;
  }, [requests]);

  return {
    openFor: useCallback((brandId: string) => open.get(brandId) ?? null, [open]),
    reload: () => fireAndForget(refetch()),
  };
}
