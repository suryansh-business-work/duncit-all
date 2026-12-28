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
 * The partner's open deletion requests, looked up by brand or product — every
 * brand's, or one brand's with its products (`brandId`). A failed
 * lookup is reported through `onError`; the list still works without it (the
 * row then offers Delete, which the server refuses while a request is open).
 * RN twin of the Partner app's useDeletionRequests.
 */
export function useBrandDeletionRequests(
  onError: (error: unknown) => void,
  brandId: string | null = null,
) {
  const [requests, setRequests] = useState<DeletionRequestRow[]>([]);
  const load = useCallback(async () => {
    const data = await graphqlRequest(
      MyCatalogDeletionRequestsDocument,
      { brandId },
      { auth: true },
    );
    setRequests(data.myCatalogDeletionRequests);
  }, [brandId]);
  const { refetch } = useReloadableQuery(load, { onError });

  const open = useMemo(() => {
    const byTarget = new Map<string, DeletionRequestRow>();
    for (const request of requests) {
      const target =
        request.kind === CatalogDeletionKind.Brand ? request.brand_id : request.product_id;
      const key = `${request.kind}:${target}`;
      if (OPEN_STATUSES.has(request.status) && !byTarget.has(key)) byTarget.set(key, request);
    }
    return byTarget;
  }, [requests]);

  return {
    openFor: useCallback(
      (id: string, kind = CatalogDeletionKind.Brand) => open.get(`${kind}:${id}`) ?? null,
      [open],
    ),
    reload: () => fireAndForget(refetch()),
  };
}
