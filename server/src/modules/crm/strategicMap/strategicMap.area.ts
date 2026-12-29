import { Types, type PipelineStage } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { distanceKm, locationPoint, zonePoint, type GeoPoint } from '@modules/platform/location/location.geo';
import { LIVE_USERS } from '@modules/platform/analytics/entity/users.data';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { StrategicEntityModel } from '@modules/crm/strategic/strategic.model';
import { inSequence } from '@utils/in-sequence';
import { runTableAggregate, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { MAP_LIMITS } from './strategicMap.constants';
import { cityKey } from './strategicMap.geocode';
import type { MapCentre } from './strategicMap.model';

/**
 * The members around a centre. Somebody counts when they have booked a pod held
 * inside the radius, or picked an area inside it in the app. A member who picked
 * only a city could be anywhere in it, so they are counted apart and never as
 * nearby.
 */

const EARTH_KM = 6378.1;
const KM_PER_DEGREE = 111.32;
const NOT_BACKED_OUT = { $ne: 'BACKED_OUT' } as const;

interface NearZones {
  location_id: Types.ObjectId;
  zones: string[];
}

export interface AreaScope {
  podIds: Types.ObjectId[];
  zones: NearZones[];
  /** The city the centre stands in, for those who picked no area. */
  city: { id: Types.ObjectId; name: string } | null;
}

interface LeanCity {
  _id: Types.ObjectId;
  location_name: string;
  city?: string;
  lat?: number | null;
  lng?: number | null;
}

interface ReachedCity {
  id: Types.ObjectId;
  name: string;
  distance: number;
}

/** The cities close enough for one of their areas to fall inside the radius. */
async function citiesInReach(centre: GeoPoint, radiusKm: number): Promise<ReachedCity[]> {
  const rows = await LocationModel.find({}).select('location_name city lat lng').lean<LeanCity[]>();
  const found = await inSequence(rows, async (row) => {
    const point = typeof row.lat === 'number' && typeof row.lng === 'number' ? { lat: row.lat, lng: row.lng } : await locationPoint(String(row._id));
    return point ? { id: row._id, name: row.city || row.location_name, distance: distanceKm(centre, point) } : null;
  });
  return found.filter((city): city is ReachedCity => city !== null && city.distance <= radiusKm + MAP_LIMITS.cityReachKm);
}

/** The areas of one city, among those members picked or pods name, that lie inside the radius. */
async function zonesInside(city: ReachedCity, centre: GeoPoint, radiusKm: number): Promise<NearZones> {
  const [picked, held] = await Promise.all([
    UserModel.distinct('profile.selected_zone_name', { 'profile.selected_location_id': city.id, ...LIVE_USERS }),
    PodModel.distinct('zone_name', { location_id: city.id }),
  ]);
  const names = [...new Set([...picked, ...held])].filter((name): name is string => Boolean(name));
  const inside = await inSequence(names, async (name) => {
    const point = await zonePoint(String(city.id), name);
    return point && distanceKm(centre, point) <= radiusKm ? name : null;
  });
  return { location_id: city.id, zones: inside.filter((name): name is string => name !== null) };
}

/** Onboarded venues inside the radius: by their own coordinates, or by where their address was placed. */
async function venuesInside(centre: GeoPoint, radiusKm: number): Promise<Types.ObjectId[]> {
  const lat = radiusKm / KM_PER_DEGREE;
  const lng = lat / Math.max(Math.cos((centre.lat * Math.PI) / 180), 0.01);
  const [own, placed] = await Promise.all([
    VenueModel.find({ lat: { $gte: centre.lat - lat, $lte: centre.lat + lat }, lng: { $gte: centre.lng - lng, $lte: centre.lng + lng } })
      .select('lat lng')
      .lean<Array<{ _id: Types.ObjectId; lat: number; lng: number }>>(),
    StrategicEntityModel.find({ entity_type: 'VENUE', partner_id: { $type: 'string' }, geo: { $geoWithin: { $centerSphere: [[centre.lng, centre.lat], radiusKm / EARTH_KM] } } })
      .select('partner_id')
      .lean<Array<{ partner_id: string }>>(),
  ]);
  return [...own.filter((venue) => distanceKm(centre, venue) <= radiusKm).map((venue) => venue._id), ...placed.map((row) => new Types.ObjectId(row.partner_id))];
}

/** Pods held inside the radius. One whose venue has no coordinates is placed by the area it names. */
async function podsInside(centre: GeoPoint, radiusKm: number, zones: readonly NearZones[]): Promise<Types.ObjectId[]> {
  const [venues, unplaced] = await Promise.all([venuesInside(centre, radiusKm), VenueModel.distinct('_id', { lat: null })]);
  const byArea = zones.filter((row) => row.zones.length > 0).map((row) => ({ venue_id: { $in: [null, ...unplaced] }, location_id: row.location_id, zone_name: { $in: row.zones } }));
  const pods = await PodModel.find({ is_test: { $ne: true }, $or: [{ venue_id: { $in: venues } }, ...byArea] })
    .select('_id')
    .lean<Array<{ _id: Types.ObjectId }>>();
  return pods.map((pod) => pod._id);
}

export async function areaScope(centre: Pick<MapCentre, 'lat' | 'lng' | 'city'>, radiusKm: number): Promise<AreaScope> {
  const cities = await citiesInReach(centre, radiusKm);
  const zones = await inSequence(cities, (city) => zonesInside(city, centre, radiusKm));
  const nearest = [...cities].sort((one, two) => one.distance - two.distance);
  const home = nearest.find((city) => cityKey(city.name) === cityKey(centre.city)) ?? nearest[0];
  return { podIds: await podsInside(centre, radiusKm, zones), zones, city: home ? { id: home.id, name: home.name } : null };
}

const pickedArea = (zones: readonly NearZones[]) =>
  zones.filter((row) => row.zones.length > 0).map((row) => ({ 'profile.selected_location_id': row.location_id, 'profile.selected_zone_name': { $in: row.zones } }));

const bookersOf = (podIds: Types.ObjectId[]) => PodMemberModel.distinct('user_id', { pod_id: { $in: podIds }, status: NOT_BACKED_OUT });

export interface AreaUserCounts {
  users: number;
  booked_users: number;
  selected_users: number;
  city_only_users: number;
  city_only_city: string;
}

export async function countAreaUsers(scope: AreaScope): Promise<AreaUserCounts> {
  const picked = pickedArea(scope.zones);
  const [booked, selected, cityOnly] = await Promise.all([
    UserModel.distinct('_id', { _id: { $in: await bookersOf(scope.podIds) }, ...LIVE_USERS }),
    picked.length > 0 ? UserModel.distinct('_id', { $or: picked, ...LIVE_USERS }) : Promise.resolve([]),
    scope.city ? UserModel.countDocuments({ 'profile.selected_location_id': scope.city.id, 'profile.selected_zone_name': { $in: ['', null] }, ...LIVE_USERS }) : Promise.resolve(0),
  ]);
  return {
    users: new Set([...booked, ...selected].map(String)).size,
    booked_users: booked.length,
    selected_users: selected.length,
    city_only_users: cityOnly,
    city_only_city: scope.city?.name ?? '',
  };
}

/* -------------------------------- who ------------------------------- */

export interface AreaUserRow {
  _id: Types.ObjectId;
  name: string;
  username: string;
  city: string;
  area: string;
  booked: boolean;
  selected: boolean;
  bookings: number;
  last_booked_at: Date | null;
}

const AREA_USERS: TableEntityConfig = {
  searchFields: ['name', 'username', 'city', 'area'],
  sortFields: { name: 'name', city: 'city', area: 'area', bookings: 'bookings', last_booked_at: 'last_booked_at' },
  filterFields: {
    city: { type: 'string' },
    area: { type: 'string' },
    booked: { type: 'boolean' },
    selected: { type: 'boolean' },
    bookings: { type: 'number' },
    last_booked_at: { type: 'date' },
  },
  defaultSort: { bookings: -1 },
};

/** The same people countAreaUsers counts, one row each, with why they count. */
export async function areaUserRows(scope: AreaScope, query: TableQueryInput | null | undefined) {
  const picked = pickedArea(scope.zones);
  const selected = scope.zones
    .filter((row) => row.zones.length > 0)
    .map((row) => ({ $and: [{ $eq: ['$profile.selected_location_id', row.location_id] }, { $in: ['$profile.selected_zone_name', row.zones] }] }));
  const stages: PipelineStage[] = [
    { $match: { $or: [{ _id: { $in: await bookersOf(scope.podIds) } }, ...picked], ...LIVE_USERS } },
    {
      $lookup: {
        from: PodMemberModel.collection.name,
        localField: '_id',
        foreignField: 'user_id',
        as: 'held',
        pipeline: [{ $match: { pod_id: { $in: scope.podIds }, status: NOT_BACKED_OUT } }, { $group: { _id: null, bookings: { $sum: 1 }, last: { $max: '$joined_at' } } }],
      },
    },
    { $lookup: { from: LocationModel.collection.name, localField: 'profile.selected_location_id', foreignField: '_id', as: 'home' } },
    {
      $set: {
        name: { $trim: { input: { $concat: [{ $ifNull: ['$profile.first_name', ''] }, ' ', { $ifNull: ['$profile.last_name', ''] }] } } },
        username: { $ifNull: ['$profile.username', ''] },
        city: { $ifNull: [{ $first: '$home.city' }, { $ifNull: ['$profile.city', ''] }] },
        area: { $ifNull: ['$profile.selected_zone_name', ''] },
        bookings: { $ifNull: [{ $first: '$held.bookings' }, 0] },
        last_booked_at: { $ifNull: [{ $first: '$held.last' }, null] },
        selected: selected.length > 0 ? { $or: selected } : { $literal: false },
      },
    },
    { $set: { booked: { $gt: ['$bookings', 0] } } },
    // Only what the list shows leaves the database: no phone, email or birthday.
    { $project: { name: 1, username: 1, city: 1, area: 1, booked: 1, selected: 1, bookings: 1, last_booked_at: 1 } },
  ];
  return runTableAggregate<AreaUserRow>(UserModel, stages, query, AREA_USERS);
}
