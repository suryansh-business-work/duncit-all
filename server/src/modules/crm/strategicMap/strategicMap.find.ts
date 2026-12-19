import type { PipelineStage } from 'mongoose';
import { placeUnplacedLeads, toGeoJson } from '@modules/crm/leadGeo/leadGeo.place';
import { leadModel, type StoredLead } from '@modules/crm/leadQuality/leadQuality.lead';
import { isStrategicType, RECORD_LEAD_TYPE, type LocationPrecision } from '@modules/crm/strategic/strategic.constants';
import { leadLocated, pointOf, syncLeads, syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, type StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import { loadProfiles, type StrategicProfile } from '@modules/crm/strategic/strategic.profile';
import { distanceKm, type GeoPoint } from '@modules/platform/location/location.geo';
import { MAP_LIMITS, type NearbyType } from './strategicMap.constants';
import { identityKeys, type Identified } from './strategicMap.identity';
import type { MapCentre } from './strategicMap.model';
import { placePartners, placeVenueLeads } from './strategicMap.place';

/**
 * The CRM leads and onboarded partners of one type inside a radius. The
 * database's geospatial index finds them and the great-circle distance decides:
 * nothing outside the radius gets through, however it was found. Only records
 * that exist are read; none is ever made.
 */

const within = (centre: GeoPoint, radiusKm: number, query: Record<string, unknown>): PipelineStage.GeoNear => ({
  // A little wider than asked, because the index measures on a slightly different globe; the exact distance is checked below.
  $geoNear: { near: toGeoJson(centre), key: 'geo', distanceField: 'distance_km', distanceMultiplier: 0.001, maxDistance: radiusKm * 1010, spherical: true, query },
});

/** One more than is kept, so a full list is told apart from a cut one. */
const READ = MAP_LIMITS.perType + 1;

export interface NearbyRecord extends Identified {
  profile: StrategicProfile;
  entity: StrategicEntityDoc;
  distance_km: number;
}

interface Spot {
  point: GeoPoint;
  precision: LocationPrecision;
}

/** Where a record is now: a partner's own place, the pin on its CRM lead, the address Google placed, then the lead's area. */
export function spotOf({ entity, partner, lead }: StrategicProfile): Spot | null {
  const own = pointOf(entity);
  const stored = own && entity.place ? { point: own, precision: entity.place.precision as LocationPrecision } : null;
  if (partner && stored) return stored;
  const located = lead ? leadLocated(lead, new Date()) : null;
  const onLead = located && { point: located.point, precision: located.place.precision as LocationPrecision };
  if (onLead?.precision === 'EXACT') return onLead;
  return stored?.precision === 'EXACT' ? stored : (onLead ?? stored);
}

/** Still somebody Duncit knows: a CRM lead that exists, or a partner who has not left. */
export const isThere = ({ entity, partner, lead }: StrategicProfile) => lead !== null || (partner !== null && entity.onboarding_status !== 'NOT_ONBOARDED');

async function leadsWithin(type: NearbyType, centre: MapCentre, radiusKm: number): Promise<StrategicEntityDoc[]> {
  const kind = RECORD_LEAD_TYPE[type];
  await placeUnplacedLeads(kind);
  // Placed by its city alone, a lead is somewhere in the city and not inside a radius.
  const query = { geo_precision: { $in: ['PIN', 'AREA'] } };
  const leads = await leadModel(kind).aggregate<StoredLead>([within(centre, radiusKm, query) as unknown as Record<string, unknown>, { $limit: READ }]);
  return syncLeads(type, leads);
}

const recordsWithin = (type: NearbyType, centre: MapCentre, radiusKm: number): Promise<StrategicEntityDoc[]> =>
  StrategicEntityModel.aggregate<StrategicEntityDoc>([
    within(centre, radiusKm, { entity_type: type, $or: [{ partner_id: { $type: 'string' } }, { lead_id: { $type: 'string' } }] }),
    { $limit: READ },
  ]).exec();

/** Everyone of one type inside the radius, nearest first, and whether there were more than a mapping keeps. */
export async function recordsNear(type: NearbyType, centre: MapCentre, radiusKm: number): Promise<{ records: NearbyRecord[]; truncated: boolean }> {
  if (isStrategicType(type)) {
    await syncPartners(type);
    await placePartners(type);
  }
  if (type === 'VENUE') await placeVenueLeads(centre.city);
  const fromLeads = await leadsWithin(type, centre, radiusKm);
  const placed = await recordsWithin(type, centre, radiusKm);
  const entities = [...new Map([...placed, ...fromLeads].map((entity) => [String(entity._id), entity])).values()];
  const profiles = (await loadProfiles(entities)).filter(isThere);
  const keys = await identityKeys(type, profiles);
  const records = profiles.flatMap((profile, index): NearbyRecord[] => {
    const spot = spotOf(profile);
    if (!spot) return [];
    const distance_km = distanceKm(centre, spot.point);
    if (distance_km > radiusKm) return [];
    const { entity } = profile;
    return [{ id: String(entity._id), partner_id: entity.partner_id ?? null, keys: keys[index], ...spot, profile, entity, distance_km }];
  });
  records.sort((one, two) => one.distance_km - two.distance_km);
  return { records, truncated: fromLeads.length === READ || placed.length === READ };
}
