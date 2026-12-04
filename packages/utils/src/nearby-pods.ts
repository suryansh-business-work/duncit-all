/**
 * Discover pods near you — the range the map may ask the server for. The
 * server's own check (pod.nearby.ts: NEARBY_MAX_RADIUS_KM / NEARBY_MAX_PODS)
 * holds the same numbers, so the filter refuses exactly what the server would.
 */
export const NEARBY_PODS_LIMITS = {
  radiusMinKm: 1,
  radiusMaxKm: 25,
  radiusDefaultKm: 5,
  podsMin: 0,
  podsMax: 100,
  podsDefault: 30,
} as const;

/** One row of the `nearbyPods` answer. */
export interface NearbyPodRow<P> {
  pod: P;
  distance_km: number;
  lat: number;
  lng: number;
}

/** One pin on the map: a place and the pods on at it. */
export interface NearbyPlace<P> {
  key: string;
  lat: number;
  lng: number;
  distance_km: number;
  pods: P[];
}

/**
 * One pin per place. Pods at the same venue share its coordinates, so drawing
 * one pin each would stack them on top of each other with only the last one
 * clickable; grouped, the pin opens every pod there. Order is the server's
 * (nearest place first, then soonest pod).
 */
export function groupNearbyByPlace<P>(rows: readonly NearbyPodRow<P>[]): NearbyPlace<P>[] {
  const places = new Map<string, NearbyPlace<P>>();
  for (const row of rows) {
    const key = `${row.lat},${row.lng}`;
    const place = places.get(key);
    if (place) place.pods.push(row.pod);
    else places.set(key, { key, lat: row.lat, lng: row.lng, distance_km: row.distance_km, pods: [row.pod] });
  }
  return [...places.values()];
}
