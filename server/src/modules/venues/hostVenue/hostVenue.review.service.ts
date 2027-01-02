/**
 * Pods console › Host venue reviews: every pod held at a host's own venue, and
 * the approve / reject decision that puts it on sale or sends it back.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { podAuditService, snapshotPod } from '@modules/pods/podAudit/podAudit.service';
import { PodModel, type IPod } from '@modules/pods/pod/pod.model';
import { fulfilEventRequestsForPod } from '@modules/venues/eventRequest/eventRequest.fulfil';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { runHostVenueChecks } from './hostVenue.checks';
import { cleanDecision, type HostVenueDecisionInput } from './hostVenue.decision';
import { HOST_VENUE_GOOGLE_STATUSES, type HostVenueRound } from './hostVenue.model';
import { hostVenueRejectionText, notifyHostVenueDecision, readerFor } from './hostVenue.notify';
import { mapsUrlFor, readPlaceOrNull } from './hostVenue.places';

export const HOST_VENUE_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['pod_title', 'host_venue.name', 'host_venue.address'],
  sortFields: {
    submitted_at: 'host_venue.review.submitted_at',
    pod_date_time: 'pod_date_time',
    pod_title: 'pod_title',
    venue_name: 'host_venue.name',
    ai_confidence: 'host_venue.ai.confidence',
  },
  filterFields: {
    pod_title: { type: 'string' },
    venue_name: { type: 'string', path: 'host_venue.name' },
    review_status: { type: 'enum', path: 'host_venue.review.status' },
    google_status: { type: 'enum', path: 'host_venue.google_check.status' },
    pod_date_time: { type: 'date' },
  },
  defaultSort: { 'host_venue.review.submitted_at': -1 },
};

interface Person {
  _id: Types.ObjectId;
  profile?: { first_name?: string; last_name?: string };
}

const fullName = (person?: Person) => `${person?.profile?.first_name ?? ''} ${person?.profile?.last_name ?? ''}`.trim();

/** Host and city names for a page of rows, in one read each. */
async function namesFor(pods: IPod[]) {
  const hostIds = pods.map((pod) => pod.pod_hosts_id?.[0]).filter(Boolean);
  const locationIds = pods.map((pod) => pod.location_id).filter(Boolean);
  const [hosts, cities] = await Promise.all([
    UserModel.find({ _id: { $in: hostIds } }).select('profile.first_name profile.last_name').lean<Person[]>(),
    LocationModel.find({ _id: { $in: locationIds } })
      .select('location_name')
      .lean<{ _id: Types.ObjectId; location_name?: string }[]>(),
  ]);
  return {
    hosts: new Map(hosts.map((host) => [String(host._id), fullName(host)])),
    cities: new Map(cities.map((city) => [String(city._id), city.location_name ?? ''])),
  };
}

type Names = Awaited<ReturnType<typeof namesFor>>;

function toRow(pod: IPod, names: Names) {
  const venue = pod.host_venue!;
  return {
    id: String(pod._id),
    pod_code: pod.pod_id ?? '',
    pod_title: pod.pod_title ?? '',
    host_name: names.hosts.get(String(pod.pod_hosts_id?.[0])) ?? '',
    venue_name: venue.name,
    venue_address: venue.address ?? '',
    city_name: names.cities.get(String(pod.location_id)) ?? '',
    pod_date_time: pod.pod_date_time ? new Date(pod.pod_date_time).toISOString() : '',
    submitted_at: new Date(venue.review.submitted_at).toISOString(),
    review_status: venue.review.status,
    ai_confidence: venue.ai?.confidence ?? null,
    google_status: HOST_VENUE_GOOGLE_STATUSES.find((status) => status === venue.google_check?.status) ?? null,
  };
}

export async function hostVenueReviewsTable(input?: TableQueryInput | null) {
  const { docs, total, page, page_size } = await runTableQuery<IPod>(
    PodModel,
    { 'host_venue.review.submitted_at': { $ne: null } },
    input,
    HOST_VENUE_TABLE_CONFIG
  );
  const names = await namesFor(docs);
  return { rows: docs.map((pod) => toRow(pod, names)), total, page, page_size };
}

function notFound(): never {
  throw new GraphQLError('This venue review was not found', { extensions: { code: 'NOT_FOUND' } });
}

async function findReviewed(podDocId: string) {
  if (!Types.ObjectId.isValid(podDocId)) notFound();
  const pod = await PodModel.findById(podDocId);
  if (!pod?.host_venue) notFound();
  return pod;
}

/** One request in full, with what Google says about the place right now. */
export async function hostVenueReview(podDocId: string) {
  const pod = await findReviewed(podDocId);
  const venue = pod.host_venue!;
  const placeId = venue.google_place_id ?? venue.google_check?.place_id ?? null;
  const rounds = venue.rounds ?? [];
  const deciderIds = [venue.review.decided_by, ...rounds.map((round) => round.decided_by)].filter(Boolean);
  const [names, googlePlace, deciders] = await Promise.all([
    namesFor([pod]),
    placeId ? readPlaceOrNull(placeId) : null,
    UserModel.find({ _id: { $in: deciderIds } }).select('profile.first_name profile.last_name').lean<Person[]>(),
  ]);
  const deciderNames = new Map(deciders.map((person) => [String(person._id), fullName(person)]));
  const nameOf = (id: unknown) => deciderNames.get(String(id)) ?? '';
  return {
    row: toRow(pod, names),
    landmark: venue.landmark ?? '',
    google_place_id: venue.google_place_id ?? null,
    image_urls: [...(venue.image_urls ?? [])],
    maps_url: mapsUrlFor(venue),
    commission_pct: venue.commission_pct,
    ai_summary: venue.ai?.summary ?? '',
    ai_checked_at: venue.ai?.checked_at?.toISOString() ?? null,
    google_checked_at: venue.google_check?.checked_at?.toISOString() ?? null,
    rejection_reason: venue.review.reason ?? '',
    reason_codes: [...(venue.review.reason_codes ?? [])],
    note: venue.review.note ?? '',
    decided_at: venue.review.decided_at?.toISOString() ?? null,
    decided_by_name: nameOf(venue.review.decided_by),
    rounds: rounds.map((round) => ({
      status: round.status,
      decided_at: new Date(round.decided_at).toISOString(),
      decided_by_name: nameOf(round.decided_by),
      reason_codes: [...(round.reason_codes ?? [])],
      note: round.note ?? '',
      venue_name: round.name ?? '',
      venue_address: round.address ?? '',
    })),
    google_place: googlePlace,
  };
}

export async function recheckHostVenueReview(podDocId: string) {
  await findReviewed(podDocId);
  await runHostVenueChecks(podDocId);
  return hostVenueReview(podDocId);
}

/**
 * Approves or rejects a waiting venue. The write is conditional on the request
 * still being PENDING, so two reviewers (or a retried click) decide it once:
 * repeating the same decision answers with it, a different one is refused.
 */
export async function decideHostVenueReview(podDocId: string, input: HostVenueDecisionInput, actorUserId: string) {
  const { approve } = input;
  const { codes, note } = cleanDecision(input);
  const pod = await findReviewed(podDocId);
  if (approve && new Date(pod.pod_date_time).getTime() <= Date.now()) {
    throw new GraphQLError('This pod’s start time has passed. Reject it so the host can pick a new date.', {
      extensions: { code: 'BAD_REQUEST' },
    });
  }
  const before = snapshotPod(pod);
  const status = approve ? 'APPROVED' : 'REJECTED';
  // Written in the host's language once, so every surface and old app shows the same words.
  const reader = await readerFor(String(pod.pod_hosts_id[0]));
  const text = approve ? '' : hostVenueRejectionText(reader.t, codes, note);
  const decidedAt = new Date();
  const decidedBy = new Types.ObjectId(actorUserId);
  const round: HostVenueRound = {
    status,
    decided_at: decidedAt,
    decided_by: decidedBy,
    reason_codes: codes,
    note,
    name: pod.host_venue!.name,
    address: pod.host_venue!.address ?? '',
  };
  const decided = await PodModel.findOneAndUpdate(
    {
      _id: pod._id,
      venue_approval_status: 'PENDING',
      'host_venue.review.status': 'PENDING',
      // The venue the reviewer read: a resubmit in between is a new request.
      'host_venue.review.submitted_at': pod.host_venue!.review.submitted_at,
    },
    {
      $set: {
        venue_approval_status: approve ? 'APPROVED' : 'DECLINED',
        is_active: approve,
        venue_decline_reason: approve ? null : text,
        'host_venue.review.status': status,
        'host_venue.review.reason': text,
        'host_venue.review.reason_codes': codes,
        'host_venue.review.note': note,
        'host_venue.review.decided_at': decidedAt,
        'host_venue.review.decided_by': decidedBy,
      },
      $push: { 'host_venue.rounds': round },
    },
    { new: true }
  );
  if (!decided) {
    const current = await findReviewed(podDocId);
    if (current.host_venue!.review.status === status) return hostVenueReview(podDocId);
    throw new GraphQLError('This venue has already been decided, or the pod has changed. Reload and check again.', {
      extensions: { code: 'CONFLICT' },
    });
  }
  await podAuditService.record({
    pod: decided,
    action: approve ? 'VENUE_APPROVED' : 'VENUE_DECLINED',
    source: 'ADMIN',
    actorUserId,
    before,
    note: approve ? 'External venue approved' : `External venue rejected (${codes.join(', ')}): ${note}`.trim(),
  });
  if (approve) fulfilEventRequestsForPod(decided);
  await notifyHostVenueDecision({
    podDocId: String(decided._id),
    podTitle: decided.pod_title ?? '',
    reader,
    venueName: decided.host_venue!.name,
    approved: approve,
    reason: text,
  });
  return hostVenueReview(podDocId);
}
