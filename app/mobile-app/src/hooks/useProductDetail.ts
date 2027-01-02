import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import { struckMrp } from '@duncit/utils';

import { productImages, type Product } from '@/components/details/ProductDetailSheet/types';
import { useRefreshRegistration } from '@/components/PullToRefresh';
import {
  PublicInventoryProductDocument,
  RecordProductClickDocument,
  RecordProductViewDocument,
} from '@/graphql/details';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

/** One product and the variant picked on it, for the product page and the Pod
 * Shop's detail sheet: fetched on open, counted as a view, reloaded on
 * pull-to-refresh. `source` names the caller in the error log. */
export function useProductDetail(productId: string | null, source: string) {
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(!!productId);
  const [error, setError] = useState(false);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!productId) return;
    let active = true;
    setIsLoading(true);
    setError(false);
    setProduct(null);
    setVariantId(null);
    graphqlRequest(PublicInventoryProductDocument, { productDocId: productId }, { auth: true })
      .then((data) => active && setProduct(data.publicInventoryProduct ?? null))
      .catch((e: unknown) => {
        logs.mobileApp.error(source, 'loadProduct', { error: e, productId });
        if (active) setError(true);
      })
      .finally(() => active && setIsLoading(false));
    // Forward-only engagement tracking: a view + product click each time the
    // detail opens (mirrors the mWeb pod-shop product dialog, rule 27).
    fireAndForget(
      graphqlRequest(RecordProductViewDocument, { productDocId: productId }, { auth: true }),
    );
    fireAndForget(
      graphqlRequest(
        RecordProductClickDocument,
        { productDocId: productId, variantId: null },
        { auth: true },
      ),
    );
    return () => {
      active = false;
    };
  }, [productId, attempt, source]);

  useRefreshRegistration(refetch);

  const pickVariant = (id: string) => {
    setVariantId(id);
    fireAndForget(
      graphqlRequest(
        RecordProductClickDocument,
        { productDocId: productId as string, variantId: id },
        { auth: true },
      ),
    );
  };

  const variants = product?.variants ?? [];
  const selectedVariant = variants.find((v) => v.id === variantId) ?? variants[0] ?? null;
  const images = productImages(product, selectedVariant);
  const price = selectedVariant?.unit_cost ?? product?.unit_cost ?? 0;
  const mrp = struckMrp(product, selectedVariant, price);

  return { product, isLoading, error, variants, selectedVariant, images, price, mrp, pickVariant };
}
