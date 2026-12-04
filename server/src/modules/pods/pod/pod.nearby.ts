import { GraphQLError } from 'graphql';
import { PodModel } from './pod.model';
import { podLifecycleFilter } from './pod.lifecycle';
import { loadClubSlugMap, toPub } from './pod.shared';
import type { primePodRelations } from './pod.loaders';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { distanceKm } from '@modules/platform/location/location.geo';
import { POD_VISIBLE_FILTER } from '@utils/hidden';

/**
 * Discover pods near you: the live pods (upcoming, or started and still on)
 * at venues within a radius of a point, nearest first.
 *
 * A pod has no coordinates of its own — its venue does — so the venues come
 * first: a bounding-box read (latitude/longitude ranges, cheap without a geo
 * index) narrowed to the true circle with the haversine distance the rest of
 * the server uses. The pods then follow the same visibility rules as the main
 * feed: never awaiting the venue's approval, never hidden. Virtual pods have no
 * place, so they are not on a map.
 */
export const NEARBY_MAX_RADIUS_KM = 25;
export const NEARBY_MAX_PODS = 100;
const KM_PER_DEGREE = 111.32;

export interface NearbyPodsInput {
  lat: number;
  lng: number;
  /** 1–25 km. */
  radius_km: number;
  /** 0–100; 0 answers no pods. */
  limit: number;
}

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** Refuse a point or a range the map could never ask for, naming the field. */
export function assertNearbyInput(input: NearbyPodsInput): void {
  const { lat, lng, radius_km: radius, limit } = input;
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw badInput('lat must be between -90 and 90');
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw badInput('lng must be between -180 and 180');
  if (!Number.isFinite(radius) || radius < 1 || radius > NEARBY_MAX_RADIUS_KM) {
    throw badInput(`radius_km must be between 1 and ${NEARBY_MAX_RADIUS_KM}`);
  }
  if (!Number.isInteger(limit) || limit < 0 || limit > NEARBY_MAX_PODS) {
    throw badInput(`limit must be a whole number between 0 and ${NEARBY_MAX_PODS}`);
  }
}

interface NearVenue {
  id: string;
  lat: number;
  lng: number;
  distance: number;
}

/** Venues with a pin inside the circle, keyed by id. */
async function venuesWithin(lat: number, lng: number, radius: number): Promise<Map<string, NearVenue>> {
  const dLat = radius / KM_PER_DEGREE;
  // Near the poles a degree of longitude shrinks to nothing; cap the box at the whole world.
  const dLng = Math.min(180, radius / (KM_PER_DEGREE * Math.max(Math.cos((lat * Math.PI) / 180), 1e-6)));
  const rows = await VenueModel.find(
    { lat: { $gte: lat - dLat, $lte: lat + dLat }, lng: { $gte: lng - dLng, $lte: lng + dLng } },
    { lat: 1, lng: 1 },
  ).lean<{ _id: unknown; lat: number; lng: number }[]>();
  const near = new Map<string, NearVenue>();
  for (const row of rows) {
    const distance = distanceKm({ lat, lng }, { lat: row.lat, lng: row.lng });
    if (distance <= radius) near.set(String(row._id), { id: String(row._id), lat: row.lat, lng: row.lng, distance });
  }
  return near;
}

/** The rows the page's relations are primed from — the shape primePodRelations reads. */
type PrimeRows = Parameters<typeof primePodRelations>[1];

/** What the nearby read keeps of each pod: its venue (to pair it with the pin) and start (to order it). */
interface NearbyPodDoc {
  venue_id?: string | null;
  pod_date_time: Date;
}

export interface NearbyPod {
  pod: ReturnType<typeof toPub>;
  distance_km: number;
  lat: number;
  lng: number;
}

/**
 * The nearest live pods, at most `limit`. `prime` reads the pods' clubs, hosts
 * and places for the whole page at once, as the main feed does.
 */
export async function findNearbyPods(
  input: NearbyPodsInput,
  opts?: { prime?: (docs: PrimeRows) => Promise<unknown> },
): Promise<NearbyPod[]> {
  assertNearbyInput(input);
  if (input.limit === 0) return [];
  const venues = await venuesWithin(input.lat, input.lng, input.radius_km);
  if (venues.size === 0) return [];

  const now = new Date();
  const docs = await PodModel.find({
    venue_id: { $in: [...venues.keys()] },
    is_active: true,
    venue_approval_status: { $ne: 'PENDING' },
    ...POD_VISIBLE_FILTER,
    $or: [podLifecycleFilter('UPCOMING', now), podLifecycleFilter('ONGOING', now)],
  }).lean<NearbyPodDoc[]>();

  // The pods of each venue, so every pod is paired with the venue that matched it.
  const byVenue = new Map<string, typeof docs>();
  for (const doc of docs) {
    const key = String(doc.venue_id);
    byVenue.set(key, [...(byVenue.get(key) ?? []), doc]);
  }

  const ranked = [...venues.values()]
    .flatMap((venue) => (byVenue.get(venue.id) ?? []).map((doc) => ({ doc, venue })))
    .sort((a, b) => a.venue.distance - b.venue.distance || a.doc.pod_date_time.getTime() - b.doc.pod_date_time.getTime())
    .slice(0, input.limit);

  const pageDocs = ranked.map((row) => row.doc);
  const [slugMap] = await Promise.all([loadClubSlugMap(pageDocs), opts?.prime?.(pageDocs)]);
  return ranked.map(({ doc, venue }) => ({
    pod: toPub(doc, slugMap),
    distance_km: Math.round(venue.distance * 100) / 100,
    lat: venue.lat,
    lng: venue.lng,
  }));
}
