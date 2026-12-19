import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import { HostModel } from '@modules/venues/host/host.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { placeUnplacedLeads } from '@modules/crm/leadGeo/leadGeo.place';
import { leadModel } from '@modules/crm/leadQuality/leadQuality.lead';
import { lookupProfile } from '@modules/crm/marketing/socialIntel/socialIntel.service';
import type { IntelLookup } from '@modules/crm/marketing/socialIntel/socialIntel.types';
import { RECORD_LEAD_TYPE, type LocationPrecision } from '@modules/crm/strategic/strategic.constants';
import { leadLocated, pointOf } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, type StrategicEntityDoc } from '@modules/crm/strategic/strategic.model';
import { loadPartners } from '@modules/crm/strategic/strategic.partners';
import { identityOf, leadUrlOf, loadProfile, type StrategicProfile } from '@modules/crm/strategic/strategic.profile';
import type { GeoPoint } from '@modules/platform/location/location.geo';
import { escapeRegExp } from '@utils/regex';
import { addressesIn, plainText, plainWords, venueNamed, type NamedVenue } from './strategicMap.address';
import { MAP_LIMITS, type CentreGroup, type CentreSource } from './strategicMap.constants';
import { placeAddress } from './strategicMap.geocode';
import type { MapCentre } from './strategicMap.model';

/**
 * Every address a mapping can be measured from: what the partner registered,
 * the venues their finished pods were held at, what the CRM lead says, and the
 * addresses their own Instagram posts name. A person picks one; only that one
 * is sent to Google. Instagram is read through Meta's official API, is never
 * chosen automatically, and no AI takes part.
 */

interface Spot {
  point: GeoPoint;
  precision: LocationPrecision;
  city?: string;
}

export interface CentreOption {
  key: string;
  group: CentreGroup;
  source: CentreSource;
  label: string;
  address: string;
  city: string;
  /** Pods held there, or posts that name it. */
  uses: number;
  last_used_at: Date | null;
  source_url: string;
  is_private: boolean;
  /** Coordinates somebody already saved; null until Google is asked. */
  spot: Spot | null;
}

const blank = { uses: 0, last_used_at: null, source_url: '', is_private: false, spot: null } as const;
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/* ----------------------------- onboarding ----------------------------- */

async function registered(profile: StrategicProfile): Promise<CentreOption[]> {
  const { partner, type, entity } = profile;
  if (!partner) return [];
  const option = { ...blank, key: 'registered', group: 'ONBOARDING', source: 'REGISTERED_ADDRESS', label: partner.name } as const;
  if (type === 'HOST') {
    const host = await HostModel.findById(partner.id).select('full_address').lean<{ full_address?: string }>();
    const address = str(host?.full_address);
    // Collected with the host's identity documents, so it stays marked private everywhere it goes.
    return address ? [{ ...option, address, city: entity.city, is_private: true }] : [];
  }
  const address = partner.address || [partner.area, partner.city].filter(Boolean).join(', ');
  const spot = partner.point ? { point: partner.point, precision: 'EXACT' as const } : null;
  return spot || (partner.area && address) ? [{ ...option, address, city: partner.city, spot }] : [];
}

/** The venues a host's or community's completed pods were held at, most used first. */
async function eventVenues({ partner, type }: StrategicProfile): Promise<CentreOption[]> {
  if (!partner || type === 'VENUE') return [];
  const match = type === 'HOST' ? { pod_hosts_id: { $in: partner.user_ids.map((id) => new Types.ObjectId(id)) } } : { club_id: new Types.ObjectId(partner.id) };
  const held = await PodModel.aggregate<{ _id: unknown; uses: number; last: Date }>([
    { $match: { ...match, completed_at: { $ne: null }, deleted_at: null, venue_id: { $ne: null } } },
    { $group: { _id: '$venue_id', uses: { $sum: 1 }, last: { $max: '$pod_date_time' } } },
    { $sort: { uses: -1, last: -1 } },
    { $limit: 20 },
  ]);
  const venues = new Map((await loadPartners('VENUE', held.map((row) => String(row._id)))).map((venue) => [venue.id, venue]));
  return held.flatMap((row) => {
    const venue = venues.get(String(row._id));
    if (!venue || (!venue.point && !venue.address)) return [];
    const { name: label, address, city, point } = venue;
    return [{ ...blank, key: `event:${venue.id}`, group: 'EVENT' as const, source: 'EVENT_VENUE' as const, label, address, city, uses: row.uses, last_used_at: row.last, spot: point && { point, precision: 'EXACT' as const } }];
  });
}

/* --------------------------------- CRM -------------------------------- */

function crmAddresses({ lead, entity }: StrategicProfile): CentreOption[] {
  if (!lead) return [];
  const [address, area, city] = [str(lead.full_address), str(lead.area), str(lead.city)];
  const located = leadLocated(lead, new Date());
  const spot = located && { point: located.point, precision: located.place.precision as LocationPrecision };
  const option = { ...blank, group: 'CRM', label: entity.name, city, source_url: str(leadUrlOf(entity)) } as const;
  const written = [area, city].filter(Boolean).join(', ');
  return [
    ...(spot?.precision === 'EXACT' ? [{ ...option, key: 'crm-pin', source: 'CRM_PIN' as const, address: address || written, spot }] : []),
    ...(address ? [{ ...option, key: 'crm-address', source: 'CRM_ADDRESS' as const, address }] : []),
    ...(area ? [{ ...option, key: 'crm-area', source: 'CRM_AREA' as const, address: written, spot: spot?.precision === 'AREA' ? spot : null }] : []),
  ];
}

/* ------------------------------ instagram ----------------------------- */

export type InstagramRead = 'SKIP' | 'CACHED' | 'READ' | 'REFRESH';

export interface InstagramNote {
  handle: string;
  /** NONE: the record names no account. READ: its posts were read. UNREADABLE: Meta did not answer for it. */
  status: 'NONE' | 'READ' | 'UNREADABLE';
  message: string;
}

const instagramKey = (address: string) => `instagram:${createHash('sha256').update(plainText(address)).digest('hex').slice(0, 16)}`;

/** The addresses a profile names, newest post first, each once with how many posts name it. */
export function instagramAddresses({ username, profile, media }: Pick<IntelLookup, 'username' | 'profile' | 'media'>): CentreOption[] {
  const option = { ...blank, group: 'INSTAGRAM', label: `@${username}`, city: '', uses: 1 } as const;
  const bio = addressesIn(profile?.biography ?? '').map((address) => ({ ...option, key: instagramKey(address), source: 'INSTAGRAM_BIO' as const, address, source_url: `https://www.instagram.com/${username}/` }));
  const posts = [...media]
    .sort((one, two) => (two.timestamp ?? '').localeCompare(one.timestamp ?? ''))
    .flatMap((post) =>
      addressesIn(post.caption).map((address) => ({
        ...option,
        key: instagramKey(address),
        source: 'INSTAGRAM_POST' as const,
        address,
        last_used_at: post.timestamp ? new Date(post.timestamp) : null,
        source_url: post.permalink,
      }))
    );
  const found = new Map<string, CentreOption>();
  for (const row of [...bio, ...posts]) {
    const before = found.get(row.key);
    found.set(row.key, before ? { ...before, uses: before.uses + 1 } : row);
  }
  return [...found.values()].slice(0, MAP_LIMITS.instagramAddresses);
}

async function fromInstagram(profile: StrategicProfile, read: InstagramRead): Promise<{ options: CentreOption[]; instagram: InstagramNote }> {
  const handle = identityOf(profile).instagram;
  if (!handle || read === 'SKIP') return { options: [], instagram: { handle, status: 'NONE', message: '' } };
  const answer = await lookupProfile(handle, { media_limit: MAP_LIMITS.instagramPosts, cache_only: read === 'CACHED', refresh: read === 'REFRESH' });
  if (answer.status !== 'OK') return { options: [], instagram: { handle, status: 'UNREADABLE', message: answer.diagnostics[0]?.message ?? '' } };
  return { options: instagramAddresses(answer), instagram: { handle, status: 'READ', message: '' } };
}

/* ------------------------------- choosing ------------------------------ */

export interface CentreList {
  options: CentreOption[];
  instagram: InstagramNote;
}

/** Every address this record can be mapped from, in the order they are tried when nobody picks one. */
export async function centreOptions(entity: StrategicEntityDoc, read: InstagramRead): Promise<CentreList> {
  if (entity.lead_id) await placeUnplacedLeads(RECORD_LEAD_TYPE[entity.entity_type]);
  const profile = await loadProfile(entity);
  const [own, events, social] = await Promise.all([registered(profile), eventVenues(profile), fromInstagram(profile, read)]);
  return { options: [...own, ...events, ...crmAddresses(profile), ...social.options], instagram: social.instagram };
}

interface KnownVenue extends NamedVenue {
  address: string;
  spot: Spot;
}

const VENUES_READ = 300;

/** The CRM and onboarded venues whose name shares a word with an address, with where they are. */
async function venuesLike(address: string): Promise<KnownVenue[]> {
  const words = plainWords(address).filter((word) => word.length > 3);
  if (words.length === 0) return [];
  const name = new RegExp(words.map(escapeRegExp).join('|'), 'i');
  const [leads, partners] = await Promise.all([
    leadModel('VENUE_LEAD').find({ venue_name: name, geo_precision: { $in: ['PIN', 'AREA'] } }, 'venue_name city area full_address geo geo_precision').sort({ _id: 1 }).limit(VENUES_READ).lean(),
    StrategicEntityModel.find({ entity_type: 'VENUE', name, partner_id: { $type: 'string' }, geo: { $exists: true }, 'place.precision': 'EXACT' }).limit(VENUES_READ).lean<StrategicEntityDoc[]>(),
  ]);
  const ofPartner = partners.map((row) => ({ name: row.name, city: row.city, area: row.area, address: '', spot: { point: pointOf(row) as GeoPoint, precision: 'EXACT' as const } }));
  const taken = new Set(ofPartner.map((row) => plainText(row.name)));
  const ofLead = leads.map((lead) => ({
    name: str(lead.venue_name),
    city: str(lead.city),
    area: str(lead.area),
    address: str(lead.full_address),
    spot: { point: pointOf(lead as unknown as StrategicEntityDoc) as GeoPoint, precision: lead.geo_precision === 'PIN' ? ('EXACT' as const) : ('AREA' as const) },
  }));
  // A venue that is both a partner and a lead must not look like two that fit equally well.
  return [...ofPartner, ...ofLead.filter((row) => !taken.has(plainText(row.name)))];
}

/** A place named on Instagram is first looked for among the venues Duncit knows. */
async function knownVenueSpot(address: string): Promise<Spot | null> {
  const venue = venueNamed(address, await venuesLike(address));
  if (!venue) return null;
  const exact = venue.spot.precision === 'EXACT' || !venue.address ? null : await placeAddress(venue.address, venue.city);
  return { ...(exact?.precision === 'EXACT' ? { point: exact.point, precision: exact.precision } : venue.spot), city: venue.city };
}

/** An option on the map, or null when nothing can say where it is. */
export async function placeCentre(option: CentreOption): Promise<MapCentre | null> {
  const { key, group, source, label, address, city, is_private } = option;
  const place: Spot | null = option.spot ?? (group === 'INSTAGRAM' ? await knownVenueSpot(address) : null) ?? (await placeAddress(address, city));
  return place && { key, group, source, label, address, city: city || (place.city ?? ''), is_private, precision: place.precision, ...place.point };
}

/** The first of these that can be placed, asked for one at a time. */
export async function firstPlaced([first, ...rest]: readonly CentreOption[]): Promise<MapCentre | null> {
  if (!first) return null;
  return (await placeCentre(first)) ?? firstPlaced(rest);
}

/** The address used when nobody picked one. Instagram is left for a person to pick. */
export const defaultCentre = (options: readonly CentreOption[]): Promise<MapCentre | null> => firstPlaced(options.filter((option) => option.group !== 'INSTAGRAM'));
