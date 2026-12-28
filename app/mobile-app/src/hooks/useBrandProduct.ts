import { useCallback, useState } from 'react';

import { BrandProductsDocument } from '@/graphql/brand-products';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

/**
 * One of a brand's listings, found among the partner's own (the server keeps
 * the list to them); null when it is not there. Without `productId` — a new
 * listing — nothing is asked.
 */
export function useBrandProduct(brandId: string, productId: string | null) {
  const { t } = useTranslation();
  const [product, setProduct] = useState<BrandProduct | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await graphqlRequest(BrandProductsDocument, { brandId }, { auth: true });
    setProduct(data.myProductListings.find(({ id }) => id === productId) ?? null);
    setError(null);
  }, [brandId, productId]);
  const { isLoading, refetch } = useReloadableQuery(load, {
    enabled: productId !== null,
    onError: (err) => setError(toErrorMessage(err, t('mweb.brandOrders.loadFailed'))),
  });

  return {
    product,
    error,
    isLoading,
    refetch,
    /** A failed retry lands in `error` again; this only hands the promise off. */
    reload: () => fireAndForget(refetch()),
  };
}
