import { geocodeAddress, type GeocodedAddress, type GeoPoint } from '@modules/platform/location/location.geo';
import type { LocationPrecision } from '@modules/crm/strategic/strategic.constants';
import { plainText } from './strategicMap.address';
import { StrategicGeocodeModel } from './strategicMap.model';

/** Addresses turned into coordinates by Google, asked once a month per address. Nothing else places a record. */

async function cachedGeocode(address: string): Promise<GeocodedAddress | null> {
  const key = plainText(address);
  if (!key) return null;
  const hit = await StrategicGeocodeModel.findOne({ key }).lean<{ value: GeocodedAddress | null }>();
  if (hit?.value) return hit.value;
  const value = await geocodeAddress(address);
  // Only an answer is kept: no answer may just mean Google was unreachable.
  if (value) await StrategicGeocodeModel.updateOne({ key }, { $set: { value }, $setOnInsert: { created_at: new Date() } }, { upsert: true });
  return value;
}

/** Cities people write by their old name; Google answers with the new one. */
const RENAMED: Readonly<Record<string, string>> = { bombay: 'mumbai', bangalore: 'bengaluru', gurgaon: 'gurugram', calcutta: 'kolkata', madras: 'chennai', poona: 'pune' };
export const cityKey = (city: string): string => {
  const key = plainText(city);
  return RENAMED[key] ?? key;
};

/** The geocoded place is in the city the record names; a record that names none cannot disagree. */
function inCity(found: GeocodedAddress, city: string): boolean {
  const wanted = cityKey(city);
  return !wanted || [found.city, found.district, found.address].some((part) => plainText(part).includes(wanted));
}

export interface Placed {
  point: GeoPoint;
  precision: LocationPrecision;
  address: string;
  city: string;
  district: string;
  state: string;
  postal_code: string;
}

/**
 * An address as a point: the building, or the locality around it. A city's
 * centre, or a place in another city, is no answer at all.
 */
export async function placeAddress(address: string, city: string): Promise<Placed | null> {
  const query = city && !plainText(address).includes(cityKey(city)) ? `${address}, ${city}` : address;
  const found = address.trim() ? await cachedGeocode(query) : null;
  if (!found || found.precision === 'CITY' || !inCity(found, city)) return null;
  return { ...found, precision: found.precision };
}
