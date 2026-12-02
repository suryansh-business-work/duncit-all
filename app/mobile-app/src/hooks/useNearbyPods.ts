import { useCallback, useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { NearbyPodsDocument } from '@/graphql/nearbyPods';
import { graphqlRequest } from '@/services/graphql.client';
import type { LatLng } from '@/hooks/useNearbyCentre';

export type NearbyPodRow = ResultOf<typeof NearbyPodsDocument>['nearbyPods'][number];
export type NearbyPod = NearbyPodRow['pod'];

export interface NearbyPodsState {
  rows?: NearbyPodRow[];
  loading: boolean;
  failed: boolean;
  refetch: () => void;
}

/**
 * The live pods within `radiusKm` of `centre`, at most `limit` (the server
 * checks the same range). Nothing is asked until there is a centre. An answer
 * for an older centre or filter is dropped, so a quick filter change never
 * shows the previous search. mWeb twin: the page's NEARBY_PODS query.
 */
export function useNearbyPods(
  centre: LatLng | null,
  radiusKm: number,
  limit: number,
): NearbyPodsState {
  const [rows, setRows] = useState<NearbyPodRow[]>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const lat = centre?.lat;
  const lng = centre?.lng;

  useEffect(() => {
    if (lat === undefined || lng === undefined) return undefined;
    let live = true;
    setLoading(true);
    setFailed(false);
    graphqlRequest(NearbyPodsDocument, { input: { lat, lng, radius_km: radiusKm, limit } })
      .then((data) => {
        if (live) setRows(data.nearbyPods);
      })
      .catch((error: unknown) => {
        logs.mobileApp.warn('discoverNearby', 'nearbyPods', { error });
        if (live) setFailed(true);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [lat, lng, radiusKm, limit, attempt]);

  const refetch = useCallback(() => setAttempt((n) => n + 1), []);
  return { rows, loading, failed, refetch };
}
