import { nearbyMapDefaults, type NearbyMapValues } from '@duncit/forms/schemas';
import type { NearbyCentre, NearbyMap } from '../../types';

/** Where to look, how far and for whom: the shared rules (@duncit/forms/schemas) the CRM app and the server check too. */
export { makeNearbyMapSchema, type NearbyMapValues } from '@duncit/forms/schemas';

/** The list as it stands. An address it can no longer use gives way to the first on offer. */
export function findNearbyDefaults(map: NearbyMap, options: readonly NearbyCentre[]): NearbyMapValues {
  const values = nearbyMapDefaults(map);
  return options.some((option) => option.key === values.centre_key) ? values : { ...values, centre_key: options[0]?.key ?? '' };
}
