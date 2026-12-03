import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { MyBrandDetailsDocument } from '@/graphql/brand-list';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

export type BrandDetails = NonNullable<ResultOf<typeof MyBrandDetailsDocument>['myEcommBrand']>;

/**
 * One of the partner's own brands, at any status — null once loaded means it
 * is not theirs (or no longer exists). RN twin of the Partner app's
 * BrandDetailsRoute query.
 */
export function useBrandDetails(id: string) {
  const { t } = useTranslation();
  const [brand, setBrand] = useState<BrandDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    const data = await graphqlRequest(MyBrandDetailsDocument, { id }, { auth: true });
    setBrand(data.myEcommBrand ?? null);
  }, [id]);
  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (err) => setError(toErrorMessage(err, t('mweb.brandOrders.loadFailed'))),
  });
  return { brand, error, isLoading, reload: () => fireAndForget(refetch()) };
}
