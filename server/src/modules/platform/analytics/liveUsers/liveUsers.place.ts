import { Types } from 'mongoose';
import { userScopeFilter, type ReadScope } from '@middleware/rbac';
import { LocationModel } from '@modules/platform/location/location.model';
import { LIVE_USERS } from '../entity/users.data';

/**
 * Where members are counted: a member's city is their selected Location
 * (`profile.selected_location_id`, the analytics city key), and a Location
 * carries its country and state. Country, State and City filters therefore
 * narrow to a set of Location ids, and depend on one another through the
 * Locations themselves — a state only lists the cities it holds.
 *
 * A member with no selected city has no place: they count in the totals while
 * every location filter is "All", and fall out as soon as one is picked.
 */

export const LIVE_PLATFORM_FILTERS = ['ANDROID', 'IOS', 'MWEB'] as const;
export type LivePlatformFilter = (typeof LIVE_PLATFORM_FILTERS)[number];

export interface LiveFilter {
  country?: string | null;
  state?: string | null;
  location_id?: string | null;
  platform?: LivePlatformFilter | null;
}

export interface LivePlace {
  id: string;
  country: string;
  country_code: string;
  state: string;
  city: string;
  lat: number | null;
  lng: number | null;
}

const CACHE_MS = 5 * 60_000;
let cached: { at: number; places: LivePlace[] } | null = null;

/** Every Location, read at most once every five minutes — they change a few times a year. */
export async function loadPlaces(now = Date.now()): Promise<LivePlace[]> {
  if (cached && now - cached.at < CACHE_MS) return cached.places;
  const docs = await LocationModel.find({})
    .select('country country_code state city location_name lat lng')
    .lean<Array<{ _id: Types.ObjectId; country?: string; country_code?: string; state?: string; city?: string; location_name?: string; lat?: number | null; lng?: number | null }>>();
  const places = docs.map((doc) => ({
    id: doc._id.toHexString(),
    country: doc.country ?? '',
    country_code: (doc.country_code ?? '').toUpperCase(),
    state: doc.state ?? '',
    city: doc.city || doc.location_name || '',
    lat: typeof doc.lat === 'number' ? doc.lat : null,
    lng: typeof doc.lng === 'number' ? doc.lng : null,
  }));
  cached = { at: now, places };
  return places;
}

/** Test seam: forget the cached Locations. */
export function resetPlaceCache(): void {
  cached = null;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The Locations the filter narrows to; null when no location filter is set. */
export function placesIn(filter: LiveFilter, places: readonly LivePlace[]): LivePlace[] | null {
  const { country, state, location_id: locationId } = filter;
  if (!country && !state && !locationId) return null;
  return places.filter(
    (place) =>
      (!country || same(place.country, country)) &&
      (!state || same(place.state, state)) &&
      (!locationId || place.id === locationId)
  );
}

/**
 * The member filter for a reading: live accounts, inside the reader's own
 * place (a City or Zonal Admin's scope), inside the chosen Locations. The
 * platform filter is applied by each reader, which still needs every platform
 * for the split.
 */
export function memberMatch(filter: LiveFilter, places: readonly LivePlace[], scope: ReadScope): Record<string, unknown> {
  const chosen = placesIn(filter, places);
  return {
    ...LIVE_USERS,
    ...(scope ? userScopeFilter(scope) : {}),
    ...(chosen ? { 'profile.selected_location_id': { $in: chosen.map((place) => new Types.ObjectId(place.id)) } } : {}),
  };
}

/** Whether the reading narrows members at all — signed-out visitors have no place and drop out when it does. */
export const narrowsMembers = (filter: LiveFilter, scope: ReadScope): boolean =>
  Boolean(scope || filter.country || filter.state || filter.location_id);
