import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import {
  commissionOffersFor,
  type CommissionOfferKind,
  type MyCommissionOffer,
} from '@duncit/utils';

import { MyCommissionOffersDocument } from '@/graphql/commission-offer';
import { graphqlRequest } from '@/services/graphql.client';
import { useRefreshRegistration } from '@/components/PullToRefresh';

/**
 * The commission offers a host (or one venue) can still use. Re-read on
 * pull-to-refresh. A failed read shows none — the pod gets its offer from the
 * server either way. mWeb reads the same query.
 */
export function useCommissionOffers(
  kind: CommissionOfferKind,
  venueId?: string | null,
): MyCommissionOffer[] {
  const [offers, setOffers] = useState<MyCommissionOffer[]>([]);
  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    graphqlRequest(MyCommissionOffersDocument, {}, { auth: true })
      .then((data) => active && setOffers(data.myCommissionOffers))
      .catch((error: unknown) => {
        logs.mobileApp.warn('useCommissionOffers', 'read', { error });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useRefreshRegistration(refetch);

  return commissionOffersFor(offers, kind, venueId);
}
