import { z } from 'zod';
import { NEARBY_PODS_LIMITS } from '@duncit/utils';

import type { Translate } from './translate';

/**
 * Discover pods near you — the filter's distance and how many pods to show.
 * One schema for mWeb's dialog and the native sheet; the range is the
 * server's own (NEARBY_PODS_LIMITS), so neither can ask for what it refuses.
 */
export function makeNearbyFilterSchema(t: Translate) {
  const { radiusMinKm, radiusMaxKm, podsMin, podsMax } = NEARBY_PODS_LIMITS;
  const radiusMessage = t('discoverNearby.filter.radiusRange', { vars: { min: radiusMinKm, max: radiusMaxKm } });
  const countMessage = t('discoverNearby.filter.countRange', { vars: { min: podsMin, max: podsMax } });
  return z.object({
    radius_km: z.number().int(radiusMessage).min(radiusMinKm, radiusMessage).max(radiusMaxKm, radiusMessage),
    limit: z.number().int(countMessage).min(podsMin, countMessage).max(podsMax, countMessage),
  });
}

export type NearbyFilterValues = z.infer<ReturnType<typeof makeNearbyFilterSchema>>;

export const nearbyFilterDefaults: NearbyFilterValues = {
  radius_km: NEARBY_PODS_LIMITS.radiusDefaultKm,
  limit: NEARBY_PODS_LIMITS.podsDefault,
};
