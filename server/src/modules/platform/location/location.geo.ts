import { Types } from 'mongoose';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { escapeRegExp } from '@utils/regex';
import { LocationModel } from './location.model';

export interface GeoPoint {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;
const GEOCODE_TIMEOUT_MS = 5000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in km. */
export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

const isPoint = (lat?: number | null, lng?: number | null): lat is number =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng);

interface GeocodeResult {
  formatted_address?: string;
  partial_match?: boolean;
  types?: string[];
  address_components?: { long_name: string; types: string[] }[];
  geometry?: { location?: GeoPoint; location_type?: string };
}

/** Google's best answer for one address through the platform's Maps key; null when unset or unknown. */
async function lookUpAddress(address: string): Promise<(GeocodeResult & { point: GeoPoint }) | null> {
  const key = await getRuntimeEnvValue('GOOGLE_MAP_API');
  if (!key || !address.trim()) return null;
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${encodeURIComponent(key)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS) });
    const body = (await res.json()) as { status?: string; results?: GeocodeResult[] };
    const [best] = body.results ?? [];
    const point = best?.geometry?.location;
    if (body.status !== 'OK' || !point) {
      logs.server.warn('location-geo', 'geocode', { status: body.status, msg: 'no geocode result' });
      return null;
    }
    return { ...best, point: { lat: point.lat, lng: point.lng } };
  } catch (error) {
    logs.server.error('location-geo', 'geocode', { error, msg: 'geocode request failed' });
    return null;
  }
}

/** One address → one point. */
async function geocode(address: string): Promise<GeoPoint | null> {
  return (await lookUpAddress(address))?.point ?? null;
}

/** A street address or building against a locality's centre; anything wider names no place. */
export type AddressPrecision = 'EXACT' | 'AREA' | 'CITY';

export interface GeocodedAddress {
  point: GeoPoint;
  precision: AddressPrecision;
  address: string;
  city: string;
  district: string;
  state: string;
  postal_code: string;
}

const EXACT_TYPES = new Set(['street_address', 'premise', 'subpremise', 'establishment', 'point_of_interest', 'plus_code']);
const AREA_TYPES = new Set(['route', 'intersection', 'neighborhood', 'sublocality', 'sublocality_level_1', 'sublocality_level_2', 'postal_code']);

function precisionOf(result: GeocodeResult): AddressPrecision {
  const types = result.types ?? [];
  // A partial match is Google's nearest guess, so the building itself is not proven.
  if (!result.partial_match && types.some((type) => EXACT_TYPES.has(type))) return 'EXACT';
  return types.some((type) => AREA_TYPES.has(type) || EXACT_TYPES.has(type)) ? 'AREA' : 'CITY';
}

/** One address with how exactly Google placed it and the parts of the address it read. */
export async function geocodeAddress(address: string): Promise<GeocodedAddress | null> {
  const found = await lookUpAddress(address);
  if (!found) return null;
  const part = (type: string) => found.address_components?.find((component) => component.types.includes(type))?.long_name ?? '';
  return {
    point: found.point,
    precision: precisionOf(found),
    address: found.formatted_address ?? '',
    city: part('locality'),
    district: part('administrative_area_level_3') || part('administrative_area_level_2'),
    state: part('administrative_area_level_1'),
    postal_code: part('postal_code'),
  };
}

interface LeanLocation {
  _id: Types.ObjectId;
  location_name?: string;
  city?: string;
  state?: string;
  country?: string;
  lat?: number | null;
  lng?: number | null;
  location_zones?: { zone_name: string; lat?: number | null; lng?: number | null }[];
}

const readLocation = async (locationId: string): Promise<LeanLocation | null> =>
  Types.ObjectId.isValid(locationId)
    ? LocationModel.findById(locationId).select('location_name city state country lat lng location_zones').lean<LeanLocation>()
    : null;

const regionOf = (loc: LeanLocation) => [loc.city || loc.location_name, loc.state, loc.country].filter(Boolean).join(', ');

/** One area of a city, geocoded once and stored on it; null when the city has no such area or Google cannot place it. */
async function placedZone(loc: LeanLocation, zoneName: string): Promise<GeoPoint | null> {
  const zone = loc.location_zones?.find((z) => z.zone_name.toLowerCase() === zoneName.trim().toLowerCase());
  if (!zone) return null;
  if (isPoint(zone.lat, zone.lng)) return { lat: zone.lat, lng: zone.lng as number };
  const point = await geocode(`${zone.zone_name}, ${regionOf(loc)}`);
  if (point) {
    await LocationModel.updateOne(
      { _id: loc._id },
      { $set: { 'location_zones.$[z].lat': point.lat, 'location_zones.$[z].lng': point.lng } },
      { arrayFilters: [{ 'z.zone_name': zone.zone_name }] }
    );
  }
  return point;
}

/** An area's own point, never its city's: for counting who is really in that area. */
export async function zonePoint(locationId: string, zoneName: string): Promise<GeoPoint | null> {
  const loc = await readLocation(locationId);
  return loc ? placedZone(loc, zoneName) : null;
}

/**
 * The point a city — or an area inside it — stands for, the centre every
 * "nearby" search measures from. Admins never enter coordinates: the first
 * lookup geocodes the name with the platform Maps key and stores the answer on
 * the Location, so each area costs one Google call, ever. An area that cannot
 * be geocoded falls back to its city.
 */
export async function locationPoint(locationId: string, zoneName?: string | null): Promise<GeoPoint | null> {
  const loc = await readLocation(locationId);
  if (!loc) return null;
  const inZone = zoneName ? await placedZone(loc, zoneName) : null;
  if (inZone) return inZone;
  if (isPoint(loc.lat, loc.lng)) return { lat: loc.lat, lng: loc.lng as number };
  const point = await geocode(regionOf(loc));
  if (point) await LocationModel.updateOne({ _id: loc._id }, { $set: { lat: point.lat, lng: point.lng } });
  return point;
}

/**
 * `locationPoint` for a city given by NAME, as records that store the city
 * name rather than its Location id do (CRM leads). Matches the Location's
 * city or name, ignoring case; null when no Location carries that name.
 */
export async function cityAreaPoint(city: string, zoneName?: string | null): Promise<GeoPoint | null> {
  const name = city.trim();
  if (!name) return null;
  const exact = new RegExp(`^${escapeRegExp(name)}$`, 'i');
  const loc = await LocationModel.findOne({ $or: [{ city: exact }, { location_name: exact }] })
    .select('_id')
    .lean<{ _id: Types.ObjectId }>();
  return loc ? locationPoint(String(loc._id), zoneName) : null;
}

/** `locationPoint` memoised for one request — a search resolves each (city, area) once. */
export function pointResolver() {
  const cache = new Map<string, Promise<GeoPoint | null>>();
  return (locationId: string, zoneName?: string | null) => {
    const key = `${locationId}|${(zoneName ?? '').toLowerCase()}`;
    let hit = cache.get(key);
    if (!hit) {
      hit = locationPoint(locationId, zoneName);
      cache.set(key, hit);
    }
    return hit;
  };
}
