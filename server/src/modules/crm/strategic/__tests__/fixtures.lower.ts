import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import type { PlaceHit } from '@modules/crm/marketing/igLeads/igLead.serper';
import type { DiscoveredProfile } from '@modules/crm/marketing/igLeads/igLead.types';
import { LocationModel } from '@modules/platform/location/location.model';
import type { GeoPoint } from '@modules/platform/location/location.geo';
import { CategoryModel } from '@modules/pods/category/category.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { checkedConfig, type StrategicConfig } from '../strategic.config';
import type { SideFacts } from '../strategic.compatibility';
import type { StrategicType } from '../strategic.constants';
import { StrategicEntityModel, type StrategicEntityDoc, type StrategicFacts, type StrategicPlace } from '../strategic.model';

/** Records the lower-half suites share: one neighbourhood of Lucknow, and partners placed around it. */

export const CITY = 'Lucknow';
export const AREA = 'Gomti Nagar';
/** Where the anchors of these tests stand. */
export const CENTRE: GeoPoint = { lat: 26.85, lng: 81 };
/** The city's own centre, about 5.5 km west of the anchors. */
export const CITY_CENTRE: GeoPoint = { lat: 26.85, lng: 80.945 };
/** The locality's centre, about 1.1 km north of the anchors. */
export const AREA_CENTRE: GeoPoint = { lat: 26.86, lng: 81 };

const KM_PER_DEGREE = 111.195;
/** A point this many km due north of the centre. */
export const kmNorth = (km: number): GeoPoint => ({ lat: CENTRE.lat + km / KM_PER_DEGREE, lng: CENTRE.lng });

export const newId = () => new Types.ObjectId().toString();
let seq = 0;
const next = () => {
  seq += 1;
  return seq;
};

type Over = Record<string, unknown>;

export const ACTOR = { id: 'crm-1', name: 'Asha' };

export const seedCategory = async (name: string, level: 'SUPER' | 'CATEGORY' | 'SUB' = 'CATEGORY') =>
  String((await CategoryModel.create({ name, slug: `${name.toLowerCase().replaceAll(/\W+/g, '-')}-${next()}`, level }))._id);

/** Lucknow with its own centre and one area, both already placed, so nothing is geocoded. */
export const seedCity = async (over: Over = {}) =>
  String(
    (
      await LocationModel.create({
        location_id: `lucknow-${next()}`,
        location_name: CITY,
        city: CITY,
        state: 'Uttar Pradesh',
        location_image: 'https://img.example.test/lucknow.jpg',
        location_pincode: '226010',
        ...CITY_CENTRE,
        location_zones: [{ zone_name: AREA, ...AREA_CENTRE }],
        ...over,
      })
    )._id
  );

export const seedUser = async (over: Over = {}) =>
  String((await UserModel.create({ auth: { email: `member${next()}@example.test` }, profile: { first_name: 'Asha', last_name: 'Rao' }, ...over }))._id);

export const HOME_ADDRESS = '14 Private Lane, Aliganj, Lucknow 226024';

/** An approved host. The typed address is their home, as onboarding collects it. */
export async function seedHost(over: Over = {}) {
  const user_id = over.user_id ?? newId();
  const host = await HostModel.create({
    full_name: 'Ravi Verma',
    email: 'ravi@example.test',
    phone: '9811100001',
    full_address: HOME_ADDRESS,
    status: 'APPROVED',
    ...over,
    user_id,
  });
  return { id: String(host._id), user_id: String(user_id) };
}

/** An approved venue standing at the centre unless told otherwise. */
export const seedVenue = async (over: Over = {}) =>
  String(
    (
      await VenueModel.create({
        owner_user_id: newId(),
        venue_name: 'Clay Barn',
        venue_type: 'Studio',
        address_line1: '12 Vibhuti Khand',
        locality: AREA,
        city: CITY,
        state: 'Uttar Pradesh',
        postal_code: '226010',
        ...CENTRE,
        status: 'APPROVED',
        ...over,
      })
    )._id
  );

export const seedClub = async (over: Over = {}) =>
  String(
    (
      await ClubModel.create({
        club_id: `club-${next()}`,
        club_name: 'Lucknow Potters',
        club_whats_app_community_link: 'https://chat.whatsapp.com/potters',
        ...over,
      })
    )._id
  );

export const seedPod = (over: Over = {}) =>
  PodModel.create({
    pod_id: `pod-${next()}`,
    pod_title: 'Wheel throwing',
    pod_hosts_id: [newId()],
    club_id: newId(),
    pod_description: 'An evening at the wheel',
    pod_date_time: new Date('2026-08-01T12:00:00Z'),
    pod_type: 'PAID',
    pod_amount: 500,
    completed_at: new Date('2026-08-01T15:00:00Z'),
    ...over,
  });

export const placeOf = (over: Partial<StrategicPlace> = {}): StrategicPlace => ({
  address: '12 Vibhuti Khand, Gomti Nagar, Lucknow',
  district: '',
  state: '',
  postal_code: '',
  precision: 'EXACT',
  source: 'GOOGLE_MAPS',
  centre_kind: 'PERMANENT',
  label: 'Clay Barn',
  verified_at: new Date('2026-12-01T00:00:00Z'),
  ...over,
});

export const geoOf = (point: GeoPoint) => ({ type: 'Point' as const, coordinates: [point.lng, point.lat] });

export const FACTS: StrategicFacts = {
  events: [],
  avg_ticket_price: null,
  hourly_charge: null,
  per_person_price: null,
  minimum_spend: null,
  capacity_min: null,
  capacity_max: null,
  member_count: null,
  booking_links: [],
  maps_url: '',
};

/** An entity document as `.lean()` returns it, for tests that need no database. */
export const entityDoc = (type: StrategicType, over: Partial<StrategicEntityDoc> = {}): StrategicEntityDoc => ({
  _id: newId(),
  entity_type: type,
  partner_id: null,
  lead_id: null,
  candidate_id: null,
  user_ids: [],
  name: 'Clay Barn',
  category: '',
  super_category_id: null,
  category_ids: [],
  topics: [],
  city: CITY,
  area: AREA,
  geo: geoOf(CENTRE),
  place: placeOf(),
  onboarding_status: 'NOT_ONBOARDED',
  identity_pending: false,
  identity_note: '',
  facts: FACTS,
  quality_score: null,
  qualification: '',
  research_status: 'NEVER',
  last_researched_at: null,
  last_job_id: null,
  connections: 0,
  enriched_at: null,
  located_at: null,
  added_job_id: null,
  synced_at: null,
  created_at: new Date('2026-12-01T00:00:00Z'),
  updated_at: new Date('2026-12-01T00:00:00Z'),
  ...over,
});

/** The same entity, stored. */
export async function seedEntity(type: StrategicType, over: Partial<StrategicEntityDoc> = {}): Promise<StrategicEntityDoc> {
  const doc = await StrategicEntityModel.create(entityDoc(type, { candidate_id: newId(), ...over }));
  return doc.toObject<StrategicEntityDoc>();
}

export const entityRow = async (id: unknown) => (await StrategicEntityModel.findById(id).lean<StrategicEntityDoc>()) as StrategicEntityDoc;

export const side = (type: StrategicType, over: Partial<SideFacts> = {}): SideFacts => ({
  type,
  super_category_id: null,
  category_ids: [],
  topics: [],
  completed_events: 0,
  precision: null,
  price_per_person: null,
  session_cost: null,
  budget_max: null,
  size_min: null,
  size_max: null,
  has_contact: false,
  has_booking: false,
  ...over,
});

export const config = (over: Over = {}): StrategicConfig => checkedConfig({ targets: ['HOST', 'VENUE', 'COMMUNITY'], ...over });

/** A Google Maps listing with its own pin. */
export const listing = (title: string, point: GeoPoint | null, over: Partial<PlaceHit> = {}): PlaceHit => ({
  title,
  address: '12 Vibhuti Khand, Gomti Nagar, Lucknow',
  phone: '',
  website: '',
  category: 'Studio',
  rating: 4.5,
  rating_count: 120,
  maps_url: 'https://www.google.com/maps?cid=1',
  ...point,
  ...over,
});

export const instagramProfile = (username: string, over: Partial<DiscoveredProfile> = {}): DiscoveredProfile => ({
  username,
  name: 'Clay Work',
  bio: 'Pottery classes',
  website: '',
  followers: 2400,
  follows: 10,
  media_count: 30,
  profile_picture_url: '',
  last_post_at: new Date().toISOString(),
  last_post_url: '',
  ...over,
});

/** What Google's Geocoding API answers for one address. */
export const geocodeAnswer = (point: GeoPoint, over: Over = {}) => ({
  status: 'OK',
  results: [
    {
      formatted_address: '12 Vibhuti Khand, Gomti Nagar, Lucknow, Uttar Pradesh 226010, India',
      types: ['premise'],
      address_components: [
        { long_name: 'Lucknow', types: ['locality', 'political'] },
        { long_name: 'Lucknow Division', types: ['administrative_area_level_2', 'political'] },
        { long_name: 'Uttar Pradesh', types: ['administrative_area_level_1', 'political'] },
        { long_name: '226010', types: ['postal_code'] },
      ],
      geometry: { location: point },
      ...over,
    },
  ],
});

export const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
