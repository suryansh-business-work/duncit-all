import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import { SHOP_ORDERING_OPEN, type PodShopOrdering } from '@duncit/utils';

import { PodShopOrderingDocument } from '@/graphql/shop';
import { graphqlRequest } from '@/services/graphql.client';

/** Whether the pod shop takes orders, or is view only ("Coming soon"). Open
 * until the server says otherwise: it refuses a held order itself. RN twin of
 * mWeb's useShopOrdering. */
export function useShopOrdering(): PodShopOrdering {
  const [ordering, setOrdering] = useState<PodShopOrdering>(SHOP_ORDERING_OPEN);
  useEffect(() => {
    let active = true;
    Promise.resolve(graphqlRequest(PodShopOrderingDocument, undefined, { auth: true }))
      .then((data) => {
        if (active && data?.podShopOrdering) setOrdering(data.podShopOrdering);
      })
      .catch((error: unknown) => logs.mobileApp.error('useShopOrdering', 'load', { error }));
    return () => {
      active = false;
    };
  }, []);
  return ordering;
}
