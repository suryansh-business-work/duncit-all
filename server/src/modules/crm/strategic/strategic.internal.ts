import type { PipelineStage } from 'mongoose';
import { placeUnplacedLeads, toGeoJson } from '@modules/crm/leadGeo/leadGeo.place';
import { leadModel, type StoredLead } from '@modules/crm/leadQuality/leadQuality.lead';
import type { GeoPoint } from '@modules/platform/location/location.geo';
import { escapeRegExp } from '@utils/regex';
import { inSequence } from '@utils/in-sequence';
import { LEAD_TYPE_OF, STRATEGIC_LIMITS, type StrategicType } from './strategic.constants';
import type { StrategicConfig } from './strategic.config';
import { fillBlanks, mapsLink } from './strategic.crm';
import { distanceFrom, type StatChange } from './strategic.discover';
import { connect, pointOf, syncLeads, syncPartners } from './strategic.entities';
import { joinLeadsToPartners, knownPartners, type KnownPartner } from './strategic.identity';
import { exactAddress } from './strategic.location';
import { StrategicEntityModel, type StrategicEntityDoc } from './strategic.model';
import { categoryNames } from './strategic.partners';

/**
 * What Duncit already holds around an anchor: onboarded partners and CRM leads
 * inside the radius, found by the database's own geospatial index. Runs before
 * any public search, so known people are never looked for as if they were new.
 */

const ADDRESSES_PER_RUN = 25;

const near = (centre: GeoPoint, radiusKm: number, query: Record<string, unknown>): PipelineStage.GeoNear => ({
  $geoNear: { near: toGeoJson(centre), key: 'geo', distanceField: 'distance_km', distanceMultiplier: 0.001, maxDistance: radiusKm * 1000, spherical: true, query },
});

/** Onboarded partners of one type inside the radius, nearest first. */
export function partnersNear(type: StrategicType, centre: GeoPoint, radiusKm: number): Promise<StrategicEntityDoc[]> {
  return StrategicEntityModel.aggregate<StrategicEntityDoc>([
    near(centre, radiusKm, { entity_type: type, onboarding_status: { $in: ['ONBOARDED', 'IN_PROGRESS'] } }),
    { $limit: STRATEGIC_LIMITS.targetsPerSource },
  ]).exec();
}

/** Venue leads the CRM could only place by city, whose typed address Google knows exactly, get their pin. */
async function pinTypedAddresses(city: string): Promise<void> {
  if (!city) return;
  const leads = await leadModel('VENUE_LEAD')
    .find({ geo_precision: 'CITY', map_link: { $in: ['', null] }, city: new RegExp(`^${escapeRegExp(city)}$`, 'i') })
    .sort({ _id: -1 })
    .limit(ADDRESSES_PER_RUN)
    .lean();
  await inSequence(leads, async (lead) => {
    const located = await exactAddress(typeof lead.full_address === 'string' ? lead.full_address : '', city, 'CRM_ADDRESS', '');
    if (located) await fillBlanks('VENUE_LEAD', String(lead._id), [{ field: 'map_link', value: mapsLink(located.point.lat, located.point.lng) }]);
  });
}

async function leadsNear(type: StrategicType, anchor: StrategicEntityDoc, centre: GeoPoint, radiusKm: number): Promise<StrategicEntityDoc[]> {
  const kind = LEAD_TYPE_OF[type];
  await placeUnplacedLeads(kind);
  if (type === 'VENUE') {
    await pinTypedAddresses(anchor.city);
    await placeUnplacedLeads(kind);
  }
  const leads = await leadModel(kind).aggregate<StoredLead>([
    // A lead placed by its city alone is somewhere in the city, not inside a radius.
    near(centre, radiusKm, { geo_precision: { $in: ['PIN', 'AREA'] } }) as unknown as Record<string, unknown>,
    { $limit: STRATEGIC_LIMITS.targetsPerSource },
  ]);
  return syncLeads(type, leads);
}

/** Every partner of a type in reach with the numbers it answers on: what a found lead is compared with. */
export async function knownAround(type: StrategicType, anchor: StrategicEntityDoc, config: StrategicConfig): Promise<KnownPartner[]> {
  const centre = pointOf(anchor);
  return centre ? knownPartners(await partnersNear(type, centre, config.radius_km)) : [];
}

export interface CategoryFilter {
  ids: ReadonlySet<string>;
  names: ReadonlySet<string>;
}

export async function categoryFilter(config: StrategicConfig): Promise<CategoryFilter | null> {
  if (config.category_ids.length === 0) return null;
  const names = await categoryNames(config.category_ids);
  return { ids: new Set(config.category_ids), names: new Set([...names.values()].map((name) => name.toLowerCase())) };
}

/** In one of the categories asked for, by id, or by name when it carries no category of its own. */
export function inCategory(entity: StrategicEntityDoc, filter: CategoryFilter | null): boolean {
  if (!filter) return true;
  const own = [entity.super_category_id ?? '', ...entity.category_ids].filter(Boolean);
  return own.some((id) => filter.ids.has(id)) || entity.topics.some((topic) => filter.names.has(topic));
}

/** Connect the anchor to every partner and lead of one type already known inside the radius. */
export async function connectKnown(type: StrategicType, anchor: StrategicEntityDoc, config: StrategicConfig, jobId: string): Promise<StatChange> {
  const centre = pointOf(anchor);
  if (!centre) return {};
  await syncPartners(type);
  const [partners, filter] = await Promise.all([partnersNear(type, centre, config.radius_km), categoryFilter(config)]);
  const joined = config.include_crm ? await joinLeadsToPartners(await leadsNear(type, anchor, centre, config.radius_km), await knownPartners(partners)) : [];
  const leads = joined.filter((entity) => !entity.partner_id);
  const wanted = (entity: StrategicEntityDoc) => String(entity._id) !== String(anchor._id) && inCategory(entity, filter);
  const found = { from_partners: config.include_onboarded ? partners.filter(wanted) : [], from_crm: leads.filter(wanted) };
  await inSequence([...found.from_partners, ...found.from_crm], (target) => connect({ anchor, target, distance_km: distanceFrom(anchor, target), job_id: jobId }));
  return { from_partners: found.from_partners.length, from_crm: found.from_crm.length };
}
