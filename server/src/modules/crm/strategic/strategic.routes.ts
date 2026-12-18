import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { outboundFetch } from '@utils/outboundFetch';
import type { GeoPoint } from '@modules/platform/location/location.geo';

/**
 * Walking and driving distances from Google's Routes API, through the same
 * Maps key the platform already uses. The only source of a travel time in
 * Strategic Onboarding: when Google does not answer, the route stays empty and
 * the reason is reported. A straight line is never turned into a route.
 */

const ENDPOINT = 'https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix';
const FIELDS = 'destinationIndex,condition,distanceMeters,duration';
const TIMEOUT_MS = 10_000;

export type TravelMode = 'WALK' | 'DRIVE';

export interface TravelLeg {
  distance_km: number;
  minutes: number;
}

export type RouteAnswer = { ok: true; legs: Array<TravelLeg | null> } | { ok: false; reason: string };

interface MatrixRow {
  destinationIndex?: number;
  condition?: string;
  distanceMeters?: number;
  duration?: string;
}

const waypoint = (point: GeoPoint) => ({ waypoint: { location: { latLng: { latitude: point.lat, longitude: point.lng } } } });

/** "412s" is seven minutes; a leg Google could not route, or answered without figures, is null. */
function legOf(row: MatrixRow): TravelLeg | null {
  const seconds = Number.parseInt(row.duration ?? '', 10);
  if (row.condition !== 'ROUTE_EXISTS' || !Number.isFinite(seconds)) return null;
  return { distance_km: Math.round((row.distanceMeters ?? 0) / 10) / 100, minutes: Math.max(1, Math.round(seconds / 60)) };
}

/** One leg per destination, in the order given. */
export async function routesFrom(origin: GeoPoint, destinations: readonly GeoPoint[], mode: TravelMode): Promise<RouteAnswer> {
  if (destinations.length === 0) return { ok: true, legs: [] };
  const key = (await getRuntimeEnvValue('GOOGLE_MAP_API')).trim();
  if (!key) return { ok: false, reason: 'The Google Maps key is not set in the Tech portal.' };
  try {
    const res = await outboundFetch('Google Routes', ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
      body: JSON.stringify({ origins: [waypoint(origin)], destinations: destinations.map(waypoint), travelMode: mode }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, reason: `Google Routes answered HTTP ${res.status}.` };
    const legs: Array<TravelLeg | null> = destinations.map(() => null);
    for (const row of (await res.json()) as MatrixRow[]) {
      // proto3 leaves out a zero, so the first destination arrives without its index.
      legs[row.destinationIndex ?? 0] = legOf(row);
    }
    return { ok: true, legs };
  } catch (error) {
    logs.server.warn('strategic', 'routes', { error, mode, msg: 'route request failed' });
    return { ok: false, reason: 'Google Routes could not be reached.' };
  }
}
