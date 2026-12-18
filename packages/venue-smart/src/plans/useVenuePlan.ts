import { useCallback, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { resolveVenuePlans, type VenuePlanOffer } from '@duncit/utils';
import { VENUE_PLAN_LIST, VENUE_PLAN_PAYMENTS, VENUE_PLAN_STATUS, type PlanPayment, type PlanStatus } from './plans.documents';

export interface VenuePlanView {
  offers: VenuePlanOffer[];
  status: PlanStatus | null;
  payments: PlanPayment[];
  loading: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
}

/** One venue's plan with the price list and its payments. Never shown from an old cache alone: money is on it. */
export function useVenuePlan(venueId: string): VenuePlanView {
  const list = useQuery(VENUE_PLAN_LIST, { fetchPolicy: 'cache-and-network' });
  const held = useQuery(VENUE_PLAN_STATUS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const paid = useQuery(VENUE_PLAN_PAYMENTS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const [readList, readHeld, readPaid] = [list.refetch, held.refetch, paid.refetch];
  const refetch = useCallback(() => Promise.all([readList(), readHeld(), readPaid()]), [readList, readHeld, readPaid]);
  const offers = useMemo(() => resolveVenuePlans(list.data?.venuePlans), [list.data]);
  const ready = list.data && held.data && paid.data;
  return {
    offers,
    status: held.data?.venuePlanStatus ?? null,
    payments: paid.data?.venuePlanPurchases ?? [],
    loading: !ready,
    error: ready ? undefined : (list.error ?? held.error ?? paid.error),
    refetch,
  };
}
