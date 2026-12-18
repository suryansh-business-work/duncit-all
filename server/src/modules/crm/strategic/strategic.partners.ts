import { Types } from 'mongoose';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { UserModel } from '@modules/access/user/user.model';
import { LocationModel } from '@modules/platform/location/location.model';
import type { GeoPoint } from '@modules/platform/location/location.geo';
import type { StrategicOnboardingStatus, StrategicType } from './strategic.constants';

/**
 * The onboarded side of Strategic Onboarding, read from the collections that
 * own it: approved hosts, approved venues, and the clubs that run a community.
 *
 * A host's typed address is their home (it is collected with their identity
 * documents), so it is never read here, never shown and never sent anywhere.
 */

export interface PartnerContact {
  name: string;
  role: string;
  phone: string;
  email: string;
  whatsapp: string;
  /** Duncit checked this WhatsApp number with a code. */
  whatsapp_verified: boolean;
}

export interface PartnerRecord {
  id: string;
  name: string;
  status: StrategicOnboardingStatus;
  user_ids: string[];
  super_category_id: string | null;
  category_ids: string[];
  /** The middle level of those alone; the CRM files it apart from the sub-category. */
  main_category_ids: string[];
  sub_category_ids: string[];
  /** Category names as written, super to sub. */
  category_names: string[];
  city: string;
  area: string;
  /** Business coordinates a venue saved. */
  point: GeoPoint | null;
  /** A public business address; '' for hosts and clubs, which have none. */
  address: string;
  state: string;
  postal_code: string;
  capacity: number | null;
  session_cost: number | null;
  price_per_person: number | null;
  amenities: string[];
  venue_type: string;
  website: string;
  updated_at: Date;
}

const ids = (values: ReadonlyArray<unknown>) => [...new Set(values.filter(Boolean).map(String))];
const names = (values: ReadonlyArray<string | null | undefined>) => [...new Set(values.map((v) => v?.trim() ?? '').filter(Boolean))];
const positive = (value: number | null | undefined) => (typeof value === 'number' && value > 0 ? value : null);

interface CategoryTriple {
  super_category_id?: unknown;
  category_id?: unknown;
  sub_category_id?: unknown;
  super_category_name?: string;
  category_name?: string;
  sub_category_name?: string;
}

const categoriesOf = (rows: readonly CategoryTriple[]) => ({
  super_category_id: ids(rows.map((r) => r.super_category_id))[0] ?? null,
  category_ids: ids(rows.flatMap((r) => [r.category_id, r.sub_category_id])),
  main_category_ids: ids(rows.map((r) => r.category_id)),
  sub_category_ids: ids(rows.map((r) => r.sub_category_id)),
  category_names: names(rows.flatMap((r) => [r.super_category_name, r.category_name, r.sub_category_name])),
});

const EMPTY = { city: '', area: '', point: null, address: '', state: '', postal_code: '', capacity: null, session_cost: null, price_per_person: null, amenities: [], venue_type: '', website: '' };
const statusOf = (status: string): StrategicOnboardingStatus => (status === 'APPROVED' ? 'ONBOARDED' : 'IN_PROGRESS');

interface HostRow {
  _id: unknown;
  user_id: unknown;
  full_name?: string;
  host_categories?: CategoryTriple[];
  status: string;
  updated_at: Date;
}

const hostRecord = (host: HostRow): PartnerRecord => ({
  ...EMPTY,
  id: String(host._id),
  name: host.full_name?.trim() || 'Host',
  status: statusOf(host.status),
  user_ids: ids([host.user_id]),
  ...categoriesOf(host.host_categories ?? []),
  updated_at: host.updated_at,
});

interface VenueRow {
  _id: unknown;
  owner_user_id: unknown;
  venue_name: string;
  venue_type?: string;
  capacity?: number;
  venue_categories?: CategoryTriple[];
  amenities?: string[];
  address_line1?: string;
  address_line2?: string;
  locality?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  lat?: number | null;
  lng?: number | null;
  pricing?: { model?: string | null; base_rate?: number; min_hours?: number } | null;
  status: string;
  updated_at: Date;
}

/** What the venue charges: per guest under PER_PAX, else for its shortest session. Null until it set a price. */
function venueRates(pricing: VenueRow['pricing']): Pick<PartnerRecord, 'session_cost' | 'price_per_person'> {
  const rate = pricing?.model ? positive(pricing.base_rate) : null;
  if (pricing?.model === 'PER_PAX') return { session_cost: null, price_per_person: rate };
  const hours = pricing?.model === 'PER_HOUR' ? Math.max(pricing.min_hours ?? 1, 1) : 1;
  return { session_cost: rate === null ? null : rate * hours, price_per_person: null };
}

function venueRecord(venue: VenueRow): PartnerRecord {
  const { lat, lng } = venue;
  return {
    ...EMPTY,
    id: String(venue._id),
    name: venue.venue_name,
    status: statusOf(venue.status),
    user_ids: ids([venue.owner_user_id]),
    ...categoriesOf(venue.venue_categories ?? []),
    city: venue.city ?? '',
    area: venue.locality ?? '',
    point: typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null,
    address: names([venue.address_line1, venue.address_line2, venue.locality, venue.city, venue.state, venue.postal_code]).join(', '),
    state: venue.state ?? '',
    postal_code: venue.postal_code ?? '',
    capacity: positive(venue.capacity),
    ...venueRates(venue.pricing),
    amenities: venue.amenities ?? [],
    venue_type: venue.venue_type ?? '',
    updated_at: venue.updated_at,
  };
}

interface ClubRow {
  _id: unknown;
  club_name: string;
  location_id?: unknown;
  locality?: string;
  admin_user_ids?: unknown[];
  category_id?: unknown;
  super_category_id?: unknown;
  updated_at: Date;
}

/** Category names by id, for records that store only the ids. */
export async function categoryNames(wanted: readonly string[]): Promise<Map<string, string>> {
  const valid = wanted.filter((id) => Types.ObjectId.isValid(id));
  if (valid.length === 0) return new Map();
  const rows = await CategoryModel.find({ _id: { $in: valid } }).select('name').lean<Array<{ _id: unknown; name: string }>>();
  return new Map(rows.map((row) => [String(row._id), row.name]));
}

async function clubRecords(clubs: readonly ClubRow[]): Promise<PartnerRecord[]> {
  const [categories, places] = await Promise.all([
    categoryNames(ids(clubs.flatMap((club) => [club.super_category_id, club.category_id]))),
    LocationModel.find({ _id: { $in: ids(clubs.map((club) => club.location_id)) } })
      .select('location_name city state')
      .lean<Array<{ _id: unknown; location_name?: string; city?: string; state?: string }>>(),
  ]);
  const placeOf = new Map(places.map((place) => [String(place._id), place]));
  return clubs.map((club) => {
    const place = placeOf.get(String(club.location_id));
    return {
      ...EMPTY,
      id: String(club._id),
      name: club.club_name,
      status: 'ONBOARDED',
      user_ids: ids(club.admin_user_ids ?? []),
      super_category_id: ids([club.super_category_id])[0] ?? null,
      category_ids: ids([club.category_id]),
      main_category_ids: ids([club.category_id]),
      sub_category_ids: [],
      category_names: names([categories.get(String(club.super_category_id)), categories.get(String(club.category_id))]),
      city: place?.city || place?.location_name || '',
      area: club.locality ?? '',
      state: place?.state ?? '',
      updated_at: club.updated_at,
    };
  });
}

/** A club counts as a community only while it runs a WhatsApp community or group of its own. */
const COMMUNITY_CLUB = {
  is_active: true,
  is_hidden: { $ne: true },
  $or: [{ club_whats_app_community_link: { $nin: ['', null] } }, { club_whats_app_group_link: { $nin: ['', null] } }],
};
const IN_ONBOARDING = { status: { $in: ['SUBMITTED', 'APPROVED'] }, is_active: { $ne: false } };

const FIELDS = {
  HOST: 'user_id full_name host_categories status updated_at',
  VENUE:
    'owner_user_id venue_name venue_type capacity venue_categories amenities address_line1 address_line2 locality city state postal_code lat lng pricing.model pricing.base_rate pricing.min_hours status updated_at',
  COMMUNITY: 'club_name location_id locality admin_user_ids category_id super_category_id updated_at',
} as const;

/** The partners of one type that belong in Strategic Onboarding, with when each last changed. */
export async function partnerVersions(type: StrategicType): Promise<Array<{ id: string; updated_at: Date }>> {
  type Version = { _id: unknown; updated_at: Date };
  const fields = 'updated_at';
  let rows: Version[];
  if (type === 'HOST') rows = await HostModel.find(IN_ONBOARDING).select(fields).lean<Version[]>();
  else if (type === 'VENUE') rows = await VenueModel.find(IN_ONBOARDING).select(fields).lean<Version[]>();
  else rows = await ClubModel.find(COMMUNITY_CLUB).select(fields).lean<Version[]>();
  return rows.map((row) => ({ id: String(row._id), updated_at: row.updated_at }));
}

/** The partners of one type whose onboarding is finished: approved, not merely booked, applied or half done. */
export async function onboardedIds(type: StrategicType): Promise<string[]> {
  const approved = { status: 'APPROVED', is_active: { $ne: false } };
  let rows: unknown[];
  if (type === 'HOST') rows = await HostModel.find(approved).distinct('_id');
  else if (type === 'VENUE') rows = await VenueModel.find(approved).distinct('_id');
  else rows = await ClubModel.find(COMMUNITY_CLUB).distinct('_id');
  return rows.map(String);
}

export async function loadPartners(type: StrategicType, wanted: readonly string[]): Promise<PartnerRecord[]> {
  const filter = { _id: { $in: wanted.filter((id) => Types.ObjectId.isValid(id)) } };
  if (type === 'HOST') return (await HostModel.find(filter).select(FIELDS.HOST).lean<HostRow[]>()).map(hostRecord);
  if (type === 'VENUE') return (await VenueModel.find(filter).select(FIELDS.VENUE).lean<VenueRow[]>()).map(venueRecord);
  return clubRecords(await ClubModel.find(filter).select(FIELDS.COMMUNITY).lean<ClubRow[]>());
}

export interface PartnerEvent {
  title: string;
  date: Date;
  venue_id: string | null;
  venue_name: string;
  price: number | null;
}

/** What Duncit itself saw a partner run: completed pods only, newest first. */
export interface PartnerHistory {
  completed: number;
  avg_ticket_price: number | null;
  largest_audience: number | null;
  recent: PartnerEvent[];
  /** The venue most of those pods were held at that has coordinates of its own. */
  top_venue: { name: string; point: GeoPoint; city: string; area: string; address: string; state: string; postal_code: string } | null;
}

interface HistoryRow {
  _id: unknown;
  completed: number;
  avg_price: number | null;
  audience: number;
  recent: Array<{ title: string; date: Date; price: number; venue_id: unknown }>;
  venues: unknown[];
}

const HISTORY_KEY = { HOST: 'pod_hosts_id', VENUE: 'venue_id', COMMUNITY: 'club_id' } as const;
const RECENT_EVENTS = 10;

type PlacedVenue = NonNullable<PartnerHistory['top_venue']>;

/** The venue as a place to stand at; null when it saved no coordinates. */
function placedVenue(venue: VenueRow): PlacedVenue | null {
  const { name, city, area, address, state, postal_code, point } = venueRecord(venue);
  return point && { name, city, area, address, state, postal_code, point };
}

function mostUsed(venueIds: readonly unknown[], placed: ReadonlyMap<string, PlacedVenue | null>): PlacedVenue | null {
  const uses = new Map<string, { venue: PlacedVenue; times: number }>();
  for (const id of venueIds.map(String)) {
    const venue = placed.get(id);
    if (venue) uses.set(id, { venue, times: (uses.get(id)?.times ?? 0) + 1 });
  }
  const [best] = [...uses.values()].sort((a, b) => b.times - a.times);
  return best?.venue ?? null;
}

/**
 * Completed pods per partner. `keys` are user ids for hosts, venue ids for
 * venues and club ids for communities; a partner with none is absent.
 */
export async function duncitHistory(type: StrategicType, keys: readonly string[]): Promise<Map<string, PartnerHistory>> {
  const wanted = keys.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
  if (wanted.length === 0) return new Map();
  const key = HISTORY_KEY[type];
  const rows = await PodModel.aggregate<HistoryRow>([
    { $match: { [key]: { $in: wanted }, completed_at: { $ne: null }, deleted_at: null } },
    { $sort: { pod_date_time: -1 } },
    ...(type === 'HOST' ? [{ $unwind: '$pod_hosts_id' }, { $match: { pod_hosts_id: { $in: wanted } } }] : []),
    {
      $group: {
        _id: `$${key}`,
        completed: { $sum: 1 },
        avg_price: { $avg: { $cond: [{ $gt: ['$pod_amount', 0] }, '$pod_amount', null] } },
        audience: { $max: { $size: { $ifNull: ['$pod_attendees', []] } } },
        recent: { $push: { title: '$pod_title', date: '$pod_date_time', price: '$pod_amount', venue_id: '$venue_id' } },
        venues: { $push: '$venue_id' },
      },
    },
    { $set: { recent: { $slice: ['$recent', RECENT_EVENTS] } } },
  ]);
  const venueRows = await VenueModel.find({ _id: { $in: ids(rows.flatMap((row) => row.venues)) } })
    .select(FIELDS.VENUE)
    .lean<VenueRow[]>();
  const all = new Map(venueRows.map((venue) => [String(venue._id), venue]));
  const placed = new Map([...all].map(([id, venue]) => [id, placedVenue(venue)]));
  return new Map(
    rows.map((row) => [
      String(row._id),
      {
        completed: row.completed,
        avg_ticket_price: row.avg_price === null ? null : Math.round(row.avg_price),
        largest_audience: positive(row.audience),
        recent: row.recent.map((event) => ({
          title: event.title,
          date: event.date,
          price: positive(event.price),
          venue_id: event.venue_id ? String(event.venue_id) : null,
          venue_name: all.get(String(event.venue_id))?.venue_name ?? '',
        })),
        top_venue: mostUsed(row.venues, placed),
      },
    ])
  );
}

/** The key `duncitHistory` files a partner under. */
export const historyKeyOf = (type: StrategicType, partner: Pick<PartnerRecord, 'id' | 'user_ids'>): string =>
  type === 'HOST' ? (partner.user_ids[0] ?? '') : partner.id;

interface UserRow {
  _id: unknown;
  profile?: { first_name?: string; last_name?: string } | null;
  auth?: { email?: string | null; phone?: { number?: string | null } | null } | null;
  communication?: { whatsapp?: { number?: string | null; verified_at?: Date | null } | null } | null;
}

async function accountContacts(userIds: readonly string[], role: string): Promise<PartnerContact[]> {
  const rows = await UserModel.find({ _id: { $in: userIds.filter((id) => Types.ObjectId.isValid(id)) }, 'metadata.deleted_at': null })
    .select('profile.first_name profile.last_name auth.email auth.phone.number communication.whatsapp')
    .lean<UserRow[]>();
  return rows.map((row) => ({
    name: names([row.profile?.first_name, row.profile?.last_name]).join(' '),
    role,
    phone: row.auth?.phone?.number ?? '',
    email: row.auth?.email ?? '',
    whatsapp: row.communication?.whatsapp?.number ?? '',
    whatsapp_verified: Boolean(row.communication?.whatsapp?.verified_at),
  }));
}

const ROLE = { HOST: 'Host', VENUE: 'Venue owner', COMMUNITY: 'Community admin' } as const;

/**
 * How to reach a partner: what they gave at onboarding first, then the Duncit
 * account behind it (which is where a verified WhatsApp number lives).
 */
export async function partnerContacts(type: StrategicType, partner: PartnerRecord): Promise<PartnerContact[]> {
  const accounts = await accountContacts(partner.user_ids, ROLE[type]);
  const given = { role: ROLE[type], whatsapp: '', whatsapp_verified: false };
  if (type === 'HOST') {
    const host = await HostModel.findById(partner.id).select('full_name phone email').lean<{ full_name?: string; phone?: string; email?: string }>();
    return [{ ...given, name: host?.full_name ?? '', phone: host?.phone ?? '', email: host?.email ?? '' }, ...accounts];
  }
  if (type === 'VENUE') {
    const venue = await VenueModel.findById(partner.id).select('owner_name owner_phone owner_email').lean<{ owner_name?: string; owner_phone?: string; owner_email?: string }>();
    return [{ ...given, name: venue?.owner_name ?? '', phone: venue?.owner_phone ?? '', email: venue?.owner_email ?? '' }, ...accounts];
  }
  return accounts;
}
