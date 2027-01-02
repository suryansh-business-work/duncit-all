import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import { locationPoint } from '@modules/platform/location/location.geo';
import { assertActiveHost } from '@modules/pods/pod/pod.validation';
import { consoleReaders } from '@modules/portals/console-access';
import type { TableQueryInput } from '@utils/table-query';
import type { HostVenueDecisionInput } from './hostVenue.decision';
import type { IHostVenue } from './hostVenue.model';
import {
  assertPlacesAllowance,
  mapsUrlFor,
  placePhotos,
  placesUnavailable,
  readPlace,
  searchSuggestions,
  type GooglePlace,
} from './hostVenue.places';
import { hostVenueOptions } from './hostVenue.rates';
import {
  decideHostVenueReview,
  hostVenueReview,
  hostVenueReviewsTable,
  recheckHostVenueReview,
} from './hostVenue.review.service';
import { myHostVenues } from './hostVenue.saved';

/** Reading the queue follows the Pods console; deciding follows who may write a pod. */
const REVIEW_READ = consoleReaders('POD');
const REVIEW_DECIDE = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN'];

const SEARCHES_PER_MINUTE = 60;
const PLACES_PER_MINUTE = 30;

/** A Google call costs money, so only an active host may make one. */
async function requireHost(ctx: GraphQLContext, kind: 'search' | 'place', limit: number) {
  const user = requireAuth(ctx);
  await assertActiveHost(user.id);
  await assertPlacesAllowance(user.id, kind, limit);
}

interface PodParent {
  host_venue?: IHostVenue | null;
  pod_hosts_id?: unknown[];
}

function podHostVenue(pod: PodParent, ctx: GraphQLContext) {
  const venue = pod.host_venue;
  if (!venue) return null;
  const userId = ctx.user?.id;
  const privileged =
    (!!userId && (pod.pod_hosts_id ?? []).map(String).includes(userId)) ||
    !!ctx.user?.roles?.some((role) => REVIEW_READ.includes(role) || REVIEW_DECIDE.includes(role));
  return {
    name: venue.name,
    address: venue.address ?? '',
    landmark: venue.landmark ?? '',
    google_place_id: venue.google_place_id ?? null,
    image_urls: [...(venue.image_urls ?? [])],
    review_status: venue.review.status,
    closed: !!venue.closed_at,
    maps_url: mapsUrlFor(venue),
    rejection_reason: privileged ? venue.review.reason || null : null,
    commission_pct: privileged ? venue.commission_pct : null,
  };
}

export const hostVenueResolvers = {
  Pod: {
    host_venue: (pod: PodParent, _args: unknown, ctx: GraphQLContext) => podHostVenue(pod, ctx),
  },
  HostVenueGooglePlace: {
    photos: (place: GooglePlace) => placePhotos(place.photo_refs),
  },
  Query: {
    hostVenueOptions: (_p: unknown, _a: unknown, ctx: GraphQLContext) => hostVenueOptions(requireAuth(ctx).id),
    myHostVenues: (_p: unknown, _a: unknown, ctx: GraphQLContext) => myHostVenues(requireAuth(ctx).id),
    hostVenuePlaceSearch: async (
      _p: unknown,
      args: { query: string; session_token: string; location_id?: string | null },
      ctx: GraphQLContext
    ) => {
      await requireHost(ctx, 'search', SEARCHES_PER_MINUTE);
      const near = args.location_id ? await locationPoint(args.location_id) : null;
      return searchSuggestions(args.query, args.session_token, near);
    },
    hostVenuePlace: async (_p: unknown, args: { place_id: string; session_token?: string | null }, ctx: GraphQLContext) => {
      await requireHost(ctx, 'place', PLACES_PER_MINUTE);
      if (!/^[\w-]{1,300}$/.test(args.place_id)) throw placesUnavailable();
      return readPlace(args.place_id, args.session_token);
    },
    hostVenueReviewsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, REVIEW_READ);
      return hostVenueReviewsTable(args.query);
    },
    hostVenueReview: (_p: unknown, args: { pod_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, REVIEW_READ);
      return hostVenueReview(args.pod_doc_id);
    },
  },
  Mutation: {
    decideHostVenueReview: (
      _p: unknown,
      args: { pod_doc_id: string } & HostVenueDecisionInput,
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, REVIEW_DECIDE);
      return decideHostVenueReview(args.pod_doc_id, args, user.id);
    },
    recheckHostVenueReview: (_p: unknown, args: { pod_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, REVIEW_DECIDE);
      return recheckHostVenueReview(args.pod_doc_id);
    },
  },
};
