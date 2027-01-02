/**
 * Venues console › External venues: every place a host has used that Duncit has
 * not onboarded, one row per place (hostVenueKey), with the pods held there. The
 * team reads it to decide which ones to onboard.
 *
 * Cancelled (soft-deleted) pods stay in the history and are marked as such.
 * Everything shown about a place is what its hosts typed; nothing from Google is
 * stored, so nothing from Google is listed.
 */
import { GraphQLError } from 'graphql';
import { Types, type PipelineStage } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { fetchPodAttendance, type PodAttendanceCounts } from '@modules/pods/pod/pod.attendance.loader';
import { PodModel, type IPod } from '@modules/pods/pod/pod.model';
import { runTableAggregate, runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import type { HostVenueReviewStatus } from './hostVenue.model';
import { mapsUrlFor } from './hostVenue.places';

/** The host photos shown for one place, newest pods first. */
const MAX_PHOTOS = 12;

export const EXTERNAL_VENUE_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'address'],
  sortFields: {
    venue_name: 'name',
    pods_count: 'pods_count',
    hosts_count: 'hosts_count',
    last_used_at: 'last_used_at',
  },
  filterFields: {
    venue_name: { type: 'string', path: 'name' },
    review_status: { type: 'enum', path: 'latest_status' },
    pods_count: { type: 'number' },
    last_used_at: { type: 'date' },
  },
  defaultSort: { last_used_at: -1 },
};

export const EXTERNAL_VENUE_POD_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['pod_title', 'pod_id'],
  sortFields: { pod_title: 'pod_title', pod_date_time: 'pod_date_time' },
  filterFields: {
    pod_title: { type: 'string' },
    review_status: { type: 'enum', path: 'host_venue.review.status' },
    pod_date_time: { type: 'date' },
  },
  defaultSort: { pod_date_time: -1 },
};

/** Every pod of the place, cancelled ones included. */
const allPods = {
  aggregate: (pipeline: PipelineStage[]) => PodModel.aggregate(pipeline).option({ includeDeleted: true }),
};

/** Newest use first, so `$first` is what the latest host said about the place. */
const groupByPlace = (match: Record<string, unknown>): PipelineStage[] => [
  { $match: match },
  { $sort: { 'host_venue.review.submitted_at': -1, _id: -1 } },
  {
    $group: {
      _id: '$host_venue.venue_key',
      pod_doc_id: { $first: '$_id' },
      name: { $first: '$host_venue.name' },
      address: { $first: '$host_venue.address' },
      landmark: { $first: '$host_venue.landmark' },
      google_place_id: { $first: '$host_venue.google_place_id' },
      location_id: { $first: '$location_id' },
      latest_status: { $first: '$host_venue.review.status' },
      photo_sets: { $push: '$host_venue.image_urls' },
      pod_ids: { $push: '$_id' },
      host_ids: { $addToSet: { $arrayElemAt: ['$pod_hosts_id', 0] } },
      first_used_at: { $min: '$host_venue.review.submitted_at' },
      last_used_at: { $max: '$host_venue.review.submitted_at' },
    },
  },
  { $addFields: { pods_count: { $size: '$pod_ids' }, hosts_count: { $size: '$host_ids' } } },
];

interface PlaceGroup {
  _id: string;
  pod_doc_id: Types.ObjectId;
  name: string;
  address?: string;
  landmark?: string;
  google_place_id?: string | null;
  location_id?: Types.ObjectId | null;
  latest_status: HostVenueReviewStatus;
  photo_sets: string[][];
  pod_ids: Types.ObjectId[];
  pods_count: number;
  hosts_count: number;
  first_used_at: Date;
  last_used_at: Date;
}

interface Named {
  _id: Types.ObjectId;
  profile?: { first_name?: string; last_name?: string };
}

const fullName = (person: Named) => `${person.profile?.first_name ?? ''} ${person.profile?.last_name ?? ''}`.trim();

async function userNames(ids: unknown[]): Promise<Map<string, string>> {
  const people = await UserModel.find({ _id: { $in: ids } })
    .select('profile.first_name profile.last_name')
    .lean<Named[]>();
  return new Map(people.map((person) => [String(person._id), fullName(person)]));
}

function seatTotals(ids: Types.ObjectId[], counts: Map<string, PodAttendanceCounts>): PodAttendanceCounts {
  return ids.reduce(
    (sum, id) => ({
      booked_seats: sum.booked_seats + (counts.get(String(id))?.booked_seats ?? 0),
      attended_seats: sum.attended_seats + (counts.get(String(id))?.attended_seats ?? 0),
    }),
    { booked_seats: 0, attended_seats: 0 }
  );
}

/** Rows for a page of places: cities in one read, attendance in one pair. */
async function toRows(groups: PlaceGroup[]) {
  const [cities, attendance] = await Promise.all([
    LocationModel.find({ _id: { $in: groups.map((group) => group.location_id).filter(Boolean) } })
      .select('location_name')
      .lean<{ _id: Types.ObjectId; location_name?: string }[]>(),
    fetchPodAttendance(groups.flatMap((group) => group.pod_ids.map(String))),
  ]);
  const cityNames = new Map(cities.map((city) => [String(city._id), city.location_name ?? '']));
  return groups.map((group) => ({
    id: String(group.pod_doc_id),
    name: group.name,
    address: group.address ?? '',
    city_name: cityNames.get(String(group.location_id)) ?? '',
    google_place_id: group.google_place_id ?? null,
    pods_count: group.pods_count,
    hosts_count: group.hosts_count,
    ...seatTotals(group.pod_ids, attendance),
    latest_status: group.latest_status,
    first_used_at: new Date(group.first_used_at).toISOString(),
    last_used_at: new Date(group.last_used_at).toISOString(),
  }));
}

export async function externalVenuesTable(input?: TableQueryInput | null) {
  const { docs, total, page, page_size } = await runTableAggregate<PlaceGroup>(
    allPods,
    groupByPlace({ 'host_venue.venue_key': { $gt: '' } }),
    input,
    EXTERNAL_VENUE_TABLE_CONFIG
  );
  return { rows: await toRows(docs), total, page, page_size };
}

function notFound(): never {
  throw new GraphQLError('This external venue was not found', { extensions: { code: 'NOT_FOUND' } });
}

/** A row is addressed by one of its pods, so no address ever travels in a URL. */
async function venueKeyOf(id: string): Promise<string> {
  if (!Types.ObjectId.isValid(id)) notFound();
  const pod = await PodModel.findById(id)
    .select('host_venue.venue_key')
    .setOptions({ includeDeleted: true })
    .lean<Pick<IPod, 'host_venue'>>();
  return pod?.host_venue?.venue_key || notFound();
}

export async function externalVenue(id: string) {
  const key = await venueKeyOf(id);
  const [group] = (await allPods.aggregate(groupByPlace({ 'host_venue.venue_key': key }))) as PlaceGroup[];
  const [row] = await toRows([group]);
  return {
    row,
    landmark: group.landmark ?? '',
    maps_url: mapsUrlFor(group),
    image_urls: [...new Set(group.photo_sets.flat())].slice(0, MAX_PHOTOS),
  };
}

/** The pods held at one place: who hosted, which club and its admins, who came. */
export async function externalVenuePodsTable(id: string, input?: TableQueryInput | null) {
  const key = await venueKeyOf(id);
  const { docs, total, page, page_size } = await runTableQuery<IPod>(
    PodModel,
    { 'host_venue.venue_key': key },
    input,
    EXTERNAL_VENUE_POD_TABLE_CONFIG,
    { includeDeleted: true }
  );
  const clubs = await ClubModel.find({ _id: { $in: docs.map((pod) => pod.club_id) } })
    .select('club_name admin_user_ids')
    .lean<{ _id: Types.ObjectId; club_name?: string; admin_user_ids?: Types.ObjectId[] }[]>();
  const clubById = new Map(clubs.map((club) => [String(club._id), club]));
  const [names, attendance] = await Promise.all([
    userNames([...docs.map((pod) => pod.pod_hosts_id?.[0]), ...clubs.flatMap((club) => club.admin_user_ids ?? [])]),
    fetchPodAttendance(docs.map((pod) => String(pod._id))),
  ]);
  const rows = docs.map((pod) => {
    const club = clubById.get(String(pod.club_id));
    return {
      id: String(pod._id),
      pod_code: pod.pod_id ?? '',
      pod_title: pod.pod_title ?? '',
      host_name: names.get(String(pod.pod_hosts_id?.[0])) ?? '',
      club_name: club?.club_name ?? '',
      club_admin_names: (club?.admin_user_ids ?? []).map((admin) => names.get(String(admin))).filter(Boolean),
      pod_date_time: pod.pod_date_time ? new Date(pod.pod_date_time).toISOString() : '',
      ...seatTotals([pod._id as Types.ObjectId], attendance),
      review_status: pod.host_venue!.review.status,
      cancelled: Boolean(pod.deleted_at),
    };
  });
  return { rows, total, page, page_size };
}
