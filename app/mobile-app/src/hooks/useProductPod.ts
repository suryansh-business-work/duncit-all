import { useCallback, useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { useRefreshRegistration } from '@/components/PullToRefresh';
import { PodsForProductDocument } from '@/graphql/details';
import { graphqlRequest } from '@/services/graphql.client';

export type PodOption = ResultOf<typeof PodsForProductDocument>['podsForProduct'][number];

/** Where the pod lookup stands: still loading, failed, or done. */
export type PodLookup = 'loading' | 'failed' | 'done';

/** The cheapest live pod that stocks a product: products and pods are separate
 * entities, so the catalogue product carries none. The pod is resolved silently
 * — the product stays the hero — and pull-to-refresh asks again. */
export function useProductPod(productId: string) {
  const [pod, setPod] = useState<PodOption | null>(null);
  const [lookup, setLookup] = useState<PodLookup>('loading');
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setLookup('loading');
    graphqlRequest(PodsForProductDocument, { productDocId: productId }, { auth: true })
      .then((data) => {
        if (!active) return;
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

  useRefreshRegistration(reload);

  return { pod, lookup, reload };
}
