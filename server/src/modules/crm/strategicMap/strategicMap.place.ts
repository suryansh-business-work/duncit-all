import { HostModel } from '@modules/venues/host/host.model';
import { leadModel, type StoredLead } from '@modules/crm/leadQuality/leadQuality.lead';
import type { LocationSource, CentreKind, StrategicType } from '@modules/crm/strategic/strategic.constants';
import { leadLocated, locatedSet, syncLeads, type Located } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, type StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import { loadProfiles, type StrategicProfile } from '@modules/crm/strategic/strategic.profile';
import { escapeRegExp } from '@utils/regex';
import { inSequence } from '@utils/in-sequence';
import { MAP_LIMITS } from './strategicMap.constants';
import { placeAddress, type Placed } from './strategicMap.geocode';

/**
 * Putting records that only have a written address on the map, a few per
 * mapping. What Google answers is kept on the record, so an address is asked
 * about once a month, and again as soon as somebody edits it.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** No answer may only mean Google was unreachable, so it is tried again soon. */
const RETRY_MS = 2 * DAY_MS;

const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

const isDue = (entity: StrategicEntityDoc | undefined, text: string, now: Date) => {
  const asked = entity?.addressed;
  return asked?.text !== text || asked.due_at <= now;
};

const locatedAt = (placed: Placed, address: string, source: LocationSource, centre_kind: CentreKind, now: Date): Located => {
  const { point, precision, district, state, postal_code } = placed;
  return { point, place: { address, district, state, postal_code, precision, source, centre_kind, label: '', verified_at: now } };
};

/**
 * A host's registered address is their home. They are shown by its locality
 * alone: the point is rounded to about a kilometre and the street is dropped.
 */
function locality(placed: Placed, now: Date): Located {
  const round = (value: number) => Math.round(value * 100) / 100;
  const area = [...new Set([placed.district, placed.city].filter(Boolean))].join(', ');
  return locatedAt({ ...placed, point: { lat: round(placed.point.lat), lng: round(placed.point.lng) }, precision: 'AREA', postal_code: '' }, area, 'LOCALITY', 'APPROXIMATE', now);
}

interface Written {
  entity: StrategicEntityDoc;
  text: string;
  city: string;
  toLocated: (placed: Placed, now: Date) => Located;
}

async function ask({ entity, text, city, toLocated }: Written, now: Date): Promise<boolean> {
  const placed = await placeAddress(text, city);
  const set = placed ? { ...locatedSet(toLocated(placed, now)), ...(entity.city ? {} : { city: placed.city }) } : {};
  const due_at = new Date(now.getTime() + (placed ? MAP_LIMITS.readdressMs : RETRY_MS));
  await StrategicEntityModel.updateOne({ _id: entity._id }, { $set: { ...set, addressed: { text, due_at } } });
  return placed !== null;
}

/** Google is asked one address at a time, so a busy list never turns into a burst. */
const askAll = async (rows: readonly Written[], now: Date) => (await inSequence(rows.slice(0, MAP_LIMITS.addressesPerRun), (row) => ask(row, now))).filter(Boolean).length;

/** What a partner's own record says of where they are, as text for Google; '' when it says nothing. */
function writtenBy({ type, partner, entity }: StrategicProfile, homes: ReadonlyMap<string, string>): Written {
  if (type === 'HOST') return { entity, text: homes.get(String(entity.partner_id)) ?? '', city: '', toLocated: locality };
  const city = partner?.city ?? '';
  const area = partner?.area ?? '';
  if (type === 'COMMUNITY') {
    const text = area && [area, city].filter(Boolean).join(', ');
    return { entity, text, city, toLocated: (placed, now) => locatedAt({ ...placed, precision: 'AREA' }, text, 'LOCALITY', 'APPROXIMATE', now) };
  }
  const text = partner?.address ?? '';
  return { entity, text, city, toLocated: (placed, now) => locatedAt(placed, text, 'PARTNER_ADDRESS', 'PERMANENT', now) };
}

/** Onboarded partners with no place yet: from their CRM lead when it has one, else from what they registered. */
export async function placePartners(type: StrategicType, now = new Date()): Promise<number> {
  const rows = await StrategicEntityModel.find({ entity_type: type, partner_id: { $type: 'string' }, onboarding_status: { $ne: 'NOT_ONBOARDED' }, geo: { $exists: false } }).lean<StrategicEntityDoc[]>();
  if (rows.length === 0) return 0;
  const profiles = await loadProfiles(rows);
  const onLead = profiles.map((profile) => ({ profile, located: profile.lead ? leadLocated(profile.lead, now) : null }));
  await Promise.all(onLead.map(({ profile, located }) => located && StrategicEntityModel.updateOne({ _id: profile.entity._id }, { $set: locatedSet(located) })));
  const left = onLead.filter(({ located }) => !located).map(({ profile }) => profile);
  const hosts = type === 'HOST' ? await HostModel.find({ _id: { $in: left.map((profile) => profile.entity.partner_id) } }).select('full_address').lean<Array<{ _id: unknown; full_address?: string }>>() : [];
  const homes = new Map(hosts.map((host) => [String(host._id), str(host.full_address)]));
  const written = left.map((profile) => writtenBy(profile, homes)).filter((row) => row.text && isDue(row.entity, row.text, now));
  return askAll(written, now);
}

const ADDRESSES_READ = 500;

/** Venue leads the CRM could only place by their city, whose typed address Google may know better. */
export async function placeVenueLeads(city: string, now = new Date()): Promise<number> {
  if (!city.trim()) return 0;
  const leads = await leadModel('VENUE_LEAD')
    .find({ geo_precision: 'CITY', full_address: /\S/, city: new RegExp(`^${escapeRegExp(city.trim())}$`, 'i') })
    .sort({ _id: -1 })
    .limit(ADDRESSES_READ)
    .lean();
  const known = await StrategicEntityModel.find({ entity_type: 'VENUE', lead_id: { $in: leads.map((lead) => String(lead._id)) } }).lean<StrategicEntityDoc[]>();
  const entityOf = new Map(known.map((entity) => [entity.lead_id, entity]));
  const due = leads.filter((lead) => isDue(entityOf.get(String(lead._id)), str(lead.full_address), now)).slice(0, MAP_LIMITS.addressesPerRun);
  const entities = await syncLeads('VENUE', due);
  const written = due.map((lead: StoredLead, index): Written => {
    const text = str(lead.full_address);
    return { entity: entities[index], text, city: str(lead.city), toLocated: (placed, at) => locatedAt(placed, text, placed.precision === 'EXACT' ? 'CRM_ADDRESS' : 'LOCALITY', placed.precision === 'EXACT' ? 'VERIFIED_VENUE' : 'APPROXIMATE', at) };
  });
  return askAll(written, now);
}
