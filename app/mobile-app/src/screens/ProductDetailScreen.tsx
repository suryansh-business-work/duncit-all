import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { YStack } from 'tamagui';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';
import { canOrderProduct } from '@duncit/utils';

import { AppBackground } from '@/components/AppBackground';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { ProductDetailSheet, type VariantPick } from '@/components/details/ProductDetailSheet';
import { useRefreshRegistration } from '@/components/PullToRefresh';
import { ProductPodNotice } from '@/components/shop/ProductPodNotice';
import { PodsForProductDocument } from '@/graphql/details';
import { useGoBack } from '@/hooks/useGoBack';
import { useShopOrdering } from '@/hooks/useShopOrdering';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { cartLineKey, useCartStore } from '@/stores/cart.store';
import type { RootStackParamList } from '@/navigation/types';

type PodOption = ResultOf<typeof PodsForProductDocument>['podsForProduct'][number];

/** Where the pod lookup stands: still loading, failed, or done. */
type PodLookup = 'loading' | 'failed' | 'done';

/** Standalone product detail (Pod Shop browse → tap a product). Products and
 * pods are separate entities, so the catalogue product carries no pod — we
 * resolve the cheapest live pod that stocks it (podsForProduct) and wire the
 * detail sheet's add/remove to the shared cart, keeping counts synced app-wide.
 * Stays browse-only (with a notice saying why, and a Retry when the lookup
 * failed) when no live pod stocks the product. RN twin of mWeb's
 * ProductDetailPage. */
export function ProductDetailScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'ProductDetail'>>();
  const productId = route.params.productId;
  const goBack = useGoBack();
  const { t } = useTranslation();
  // View only until Duncit can take shop orders: the product shows, buying does not.
  const orderable = canOrderProduct(useShopOrdering(), productId);
  const lines = useCartStore((s) => s.lines);
  const setLine = useCartStore((s) => s.setLine);
  const [pod, setPod] = useState<PodOption | null>(null);
  const [lookup, setLookup] = useState<PodLookup>('loading');
  const [attempt, setAttempt] = useState(0);
  const reloadPods = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setLookup('loading');
    graphqlRequest(PodsForProductDocument, { productDocId: productId }, { auth: true })
      .then((data) => {
        if (!active) return;
        // Auto-pick the cheapest stocking pod — the pod is resolved silently so
        // the product stays the hero (pod stays invisible, per req 3).
        const options = [...data.podsForProduct];
        options.sort((a, b) => a.unit_cost - b.unit_cost);
        setPod(options[0] ?? null);
        setLookup('done');
      })
      .catch((error: unknown) => {
        logs.mobileApp.error('ProductDetailScreen', 'loadPods', { error, productId });
        if (active) setLookup('failed');
      });
    return () => {
      active = false;
    };
  }, [productId, attempt]);

  // Pull-to-refresh re-resolves the pod too (the sheet reloads the product).
  useRefreshRegistration(reloadPods);

  const selection = useMemo(() => {
    if (!pod) return undefined;
    const map: Record<string, number> = {};
    for (const line of lines) {
      if (line.pod_id === pod.pod_id && line.product_id === productId) {
        map[cartLineKey(line)] = line.quantity;
      }
    }
    return map;
  }, [lines, pod, productId]);

  const onUpdateLine =
    pod == null
      ? undefined
      : (quantity: number, variant: VariantPick | null) =>
          setLine(
            {
              pod_id: pod.pod_id,
              pod_title: pod.pod_title,
              club_slug: pod.club_slug,
              product_id: productId,
              variant_id: variant?.id ?? '',
              variant_label: variant?.label ?? '',
              product_name: pod.product_name,
              image_url: variant?.image_url || pod.image_url,
              unit_cost: variant?.unit_cost ?? pod.unit_cost,
              max_quantity: variant?.max ?? pod.available_count,
              free_delivery_above: pod.free_delivery_above ?? null,
            },
            quantity,
          );

  // No notice while the lookup runs or once a pod is found (mWeb shows none then).
  let notice =
    pod == null && lookup !== 'loading' ? (
      <ProductPodNotice failed={lookup === 'failed'} onRetry={reloadPods} />
    ) : null;
  if (!orderable) {
    notice = (
      <NoticeCard
        testID="product-detail-coming-soon"
        tone="info"
        title={`${t('mweb.shop.comingSoon')}. ${t('mweb.shop.comingSoonNote')}`}
      />
    );
  }

  return (
    <YStack flex={1} testID="product-detail-screen">
      <AppBackground />
      <ProductDetailSheet
        productId={productId}
        onClose={goBack}
        selection={selection}
        maxQuantity={pod?.available_count ?? 0}
        onUpdateLine={orderable ? onUpdateLine : undefined}
        readOnly={pod == null || !orderable}
        notice={notice}
      />
    </YStack>
  );
}
