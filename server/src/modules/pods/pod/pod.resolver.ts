import { Types } from 'mongoose';
import { podService, mapPodToPublic, loadPodClubSlugMap } from './pod.service';
import { podCancellationRisk } from './pod.cancellationRisk';
import type { PodLifecycle } from './pod.lifecycle';
import type { PodRowStatus } from './pod.rowStatus';
import { podDashboardService } from './pod.dashboard';
import { podFreeArrangementsService } from './pod.freeArrangements';
import type { TableQueryInput } from '@utils/table-query';
import { coHostService } from './coHost.service';
import { podMediaService } from './podMedia.service';
import { loadClub } from '@modules/clubs/club/club.loaders';
import { loadPodAttendance } from './pod.attendance.loader';
import type { GraphQLContext } from '@context';
import type { VenueAgreement } from '@modules/venues/venueOffer/venueOffer.types';
import { requireRole, requireAuth } from '@middleware/rbac';
import { loadUserActors } from '@modules/access/user/user.loaders';
import { userService } from '@modules/access/user/user.service';
import { resolvePodPlace } from './pod.place';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { brandPolicyOf } from '@modules/commerce/podShopPolicy/podShopPolicy.lookup';
import { freeDeliveryFrom } from '@modules/commerce/podShopPolicy/podShopPolicy.rules';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { podMatchesViewer, rankPodsForViewer, type InterestPod } from './pod.interests';
import { primePodRelations } from './pod.loaders';
import { findNearbyPods, type NearbyPodsInput } from './pod.nearby';
import { throwIfClientGone } from '@utils/clientPresence';
import { reelHasAudio } from './pod.reelAudio';
import { podVisibleTo } from './pod.visibility';
import { websiteUpcomingPods } from './pod.websiteRail';
import { podMinAdvanceDaysFor } from './pod.minAdvance';
import { podMinPeople, type MinPeoplePod } from './pod.minPeople';
import { listPodViewers } from './pod.views';
import { mandatoryChargesTotal, type StoredCharge } from './pod.placeCharges';
import { websitePodPage, websitePodSitemap } from './pod.websitePage';
import { canSeeHidden } from '@utils/hidden';
import { consoleReaders } from '@modules/portals/console-access';

const ADMIN_WRITE = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN'];
/** The Pods console's pages also read for `ALL_PODS_ACCESS` — see `console-access.ts`. */
const POD_READ = consoleReaders('POD');
// Roles allowed to see pods still awaiting a venue's slot approval (admin +
// onboarding review consoles). Everyone else — including the public discovery
// feed — never receives a PENDING pod, so it stays offline until approved.
const POD_REVIEW_ROLES = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'ONBOARDING_MANAGER']);

const isAdminCtx = (ctx: GraphQLContext) =>
  !!ctx.user?.roles?.some((r) => ADMIN_WRITE.includes(r));

const canReviewPendingPods = (ctx: GraphQLContext) =>
  !!ctx.user?.roles?.some((r) => POD_REVIEW_ROLES.has(r));

/** Cancelled pods are a READ: reviewers and the Pods console (`POD_READ`) may include them. */
const canReadCancelledPods = (ctx: GraphQLContext) =>
  canReviewPendingPods(ctx) || !!ctx.user?.roles?.some((r) => POD_READ.includes(r));

/** Per-request cache of live product free-delivery thresholds (one lookup per
 * product across every pod's product_requests in the operation). */
const getProductThresholdCache = (ctx: GraphQLContext) => {
  const bag = ctx as GraphQLContext & { __podProductThresholdCache?: Map<string, Promise<any>> };
  bag.__podProductThresholdCache ??= new Map();
  return bag.__podProductThresholdCache;
};

/** The part of a mapped pod the visibility fields read. */
interface HiddenPodParent {
  is_hidden?: boolean;
  hidden_by_club?: boolean;
  hidden_reason?: string | null;
  club_id?: string | null;
}

/** Who is reading a single pod, for the hidden-pod rule (pod.visibility.ts). */
const podReader = (ctx: GraphQLContext) => ({
  userId: ctx.user?.id ?? null,
  seesHidden: canSeeHidden(ctx),
});

async function canViewMeeting(parent: any, ctx: GraphQLContext) {
  if ((parent.pod_mode ?? 'PHYSICAL') !== 'VIRTUAL') return false;
  if (isAdminCtx(ctx)) return true;
  const userId = ctx.user?.id;
  if (!userId) return false;
  const podId = parent.id ?? parent._id;
  if ((parent.pod_hosts_id ?? []).some((id: string) => String(id) === userId)) return true;
  if ((parent.pod_attendees ?? []).some((id: string) => String(id) === userId)) return true;
  return !!(await PodMemberModel.exists({ pod_id: podId, user_id: userId, status: 'JOINED' }));
}

export const podResolvers = {
  Pod: {
    pod_mode: (parent: any): string => parent.pod_mode ?? 'PHYSICAL',
    // Resolved here rather than trusted to the mapper: `Pod` is built by more
    // than one of them, and these are non-null.
    is_hidden: (parent: HiddenPodParent): boolean => !!parent.is_hidden,
    hidden_by_club: (parent: HiddenPodParent): boolean => !!parent.hidden_by_club,
    is_test: (parent: { is_test?: boolean | null }): boolean => !!parent.is_test,
    matches_interests: (parent: InterestPod, _a: unknown, ctx: GraphQLContext) => podMatchesViewer(ctx, parent),
    mandatory_charges_total: (parent: { place_charges?: StoredCharge[] | null }): number => mandatoryChargesTotal(parent.place_charges),
    // The multi-ticket discount was removed. App versions already in the stores
    // still select these non-null fields, so they always answer "off".
    ticket_discount_enabled: (): boolean => false,
    ticket_discount_tiers: (): never[] => [],
    // Staff's note to staff. Gated here, like cancellation_risk, because the
    // pod type is served to every audience.
    hidden_reason: (parent: HiddenPodParent, _a: unknown, ctx: GraphQLContext): string | null =>
      canSeeHidden(ctx) ? parent.hidden_reason || null : null,
    club_hidden_reason: async (
      parent: HiddenPodParent,
      _a: unknown,
      ctx: GraphQLContext
    ): Promise<string | null> => {
      if (!parent.hidden_by_club || !parent.club_id || !canSeeHidden(ctx)) return null;
      // Same batched read `Pod.club` uses, so a page of rows costs one lookup.
      const club = await loadClub(ctx, String(parent.club_id));
      return club?.hidden_reason || null;
    },
    // The venue's note to the host: the pod type is served to every audience,
    // so only the pod's own hosts (and staff) read it, and only while declined.
    venue_decline_reason: (
      parent: { venue_decline_reason?: string | null; venue_approval_status?: string | null; pod_hosts_id?: unknown[] },
      _a: unknown,
      ctx: GraphQLContext
    ): string | null => {
      if (parent.venue_approval_status !== 'DECLINED' || !parent.venue_decline_reason) return null;
      const userId = ctx.user?.id;
      const isHost = !!userId && (parent.pod_hosts_id ?? []).some((id) => String(id) === userId);
      return isHost || isAdminCtx(ctx) ? parent.venue_decline_reason : null;
    },
    reel_has_audio: (parent: any): Promise<boolean | null> => reelHasAudio(parent),
    // One answer for every console (see pod.minPeople); both fields share one read.
    min_people: async (parent: MinPeoplePod, _a: unknown, ctx: GraphQLContext): Promise<number> =>
      (await podMinPeople(ctx, parent)).min_people,
    min_people_source: async (parent: MinPeoplePod, _a: unknown, ctx: GraphQLContext): Promise<string | null> =>
      (await podMinPeople(ctx, parent)).source,
    // The contract as the caller's side reads it: the pod type is served to
    // every audience, so the reader's side (host / venue owner) is decided here.
    my_venue_agreement: async (
      parent: { id?: string; pod_hosts_id?: unknown[]; venue_agreement?: VenueAgreement | null },
      _a: unknown,
      ctx: GraphQLContext
    ) => {
      if (!parent.venue_agreement || !parent.id) return null;
      const { agreementViewFor } = await import('@modules/venues/venueOffer/venueOffer.agreement.view');
      return agreementViewFor({ _id: parent.id, pod_hosts_id: parent.pod_hosts_id, venue_agreement: parent.venue_agreement }, ctx.user?.id);
    },
    /**
     * The stored risk flag, for admins only. Mapped here rather than in the
     * public mapper because the pod type is served to every audience — a
     * member's feed must not carry "this pod is about to be cancelled".
     */
    cancellation_risk: (parent: any, _a: unknown, ctx: GraphQLContext) => {
      const flag = parent?.cancellation_risk;
      if (!flag?.at_risk || !isAdminCtx(ctx)) return null;
      return {
        at_risk: true,
        evaluated_at: flag.evaluated_at?.toISOString?.() ?? String(flag.evaluated_at ?? ''),
        shortfall: flag.shortfall ?? 0,
        spots_needed: flag.spots_needed ?? null,
        alerted_at: flag.alerted_at?.toISOString?.() ?? null,
        alert_count: flag.alert_count ?? 0,
      };
    },
    /**
     * Counted by the settlement roster's rule (see pod.attendance.loader), so a
     * pod's card, its detail view and the payout never disagree. Batched per
     * request: Previous Pods and club lists ask for it on every row. Live, not
     * stored: a scan after this read changes the answer, which is exactly why
     * the completed release freezes its own copy.
     */
    attendance: async (parent: any, _a: unknown, ctx: GraphQLContext) => {
      const id = parent?.id ?? parent?._id;
      if (!id) return { attended_seats: 0, booked_seats: 0, recorded: false };
      const roster = await loadPodAttendance(ctx, String(id));
      return {
        attended_seats: roster.attended_seats,
        booked_seats: roster.booked_seats,
        // "Nobody scanned" is not "nobody came" — a virtual pod, or a host who
        // never opened the scanner, must not read as total absence.
        recorded: roster.attended_seats > 0,
      };
    },
    club: async (parent: any, _a: unknown, ctx: GraphQLContext) => {
      if (!parent.club_id) return null;
      try {
        // Batched per request: a feed's pods mostly share a handful of clubs,
        // and the list resolver has already primed every one of them.
        return await loadClub(ctx, String(parent.club_id));
      } catch {
        return null;
      }
    },
    meeting_url: async (parent: any, _a: unknown, ctx: GraphQLContext): Promise<string | null> => {
      return (await canViewMeeting(parent, ctx)) ? parent.meeting_url ?? null : null;
    },
    meeting_notes: async (parent: any, _a: unknown, ctx: GraphQLContext): Promise<string | null> => {
      return (await canViewMeeting(parent, ctx)) ? parent.meeting_notes ?? null : null;
    },
    place_label: async (parent: any, _a: unknown, ctx: GraphQLContext): Promise<string | null> => {
      const place = await resolvePodPlace(parent, ctx);
      return place.label || null;
    },
    place_detail: async (parent: any, _a: unknown, ctx: GraphQLContext): Promise<string | null> => {
      const place = await resolvePodPlace(parent, ctx);
      return place.detail || null;
    },
    // Same memoised place as the two above, so a card's chip costs no extra read.
    locality: async (parent: any, _a: unknown, ctx: GraphQLContext): Promise<string | null> => {
      const place = await resolvePodPlace(parent, ctx);
      return place.locality;
    },
    host_names: async (parent: any, _a: unknown, ctx: GraphQLContext): Promise<string[]> => {
      const ids: string[] = (parent.pod_hosts_id ?? []).filter(Boolean).map(String);
      if (ids.length === 0) return [];
      // One `$in` for the WHOLE page, not one per pod: this used to be the
      // single biggest source of round trips on the home feed.
      const actors = await loadUserActors(ctx, ids);
      return ids.map((id) => actors.get(id)?.name).filter(Boolean) as string[];
    },
    liked_by_me: (parent: any, _a: unknown, ctx: GraphQLContext) => {
      const uid = ctx.user?.id;
      if (!uid) return false;
      return (parent.liked_user_ids ?? []).some((x: string) => String(x) === uid);
    },
    co_hosts: async (parent: any, _a: unknown, ctx: GraphQLContext): Promise<any[]> => {
      const entries = parent.co_hosts ?? [];
      if (entries.length === 0) return [];
      const ids = entries.map((c: any) => String(c.user_id));
      const actors = await loadUserActors(ctx, ids);
      return entries.map((c: any) => {
        const actor = actors.get(String(c.user_id));
        return {
          user_id: String(c.user_id),
          name: actor?.name ?? '',
          profile_photo: actor?.avatar_url ?? null,
          status: c.status ?? 'PENDING',
          invited_at: c.invited_at ?? '',
          responded_at: c.responded_at ?? null,
        };
      });
    },
  },
  PodProductRequest: {
    // The pod snapshot predates the threshold field, so it is always resolved
    // from the LIVE product — the same source the checkout quote reads.
    free_delivery_above: async (parent: any, _a: unknown, ctx: GraphQLContext): Promise<number | null> => {
      const id = String(parent.product_id ?? '');
      if (!Types.ObjectId.isValid(id)) return null;
      const cache = getProductThresholdCache(ctx);
      if (!cache.has(id)) {
        cache.set(id, InventoryProductModel.findById(id).select('free_delivery_above brand_id').lean().exec());
      }
      const product = await cache.get(id);
      if (!product) return null;
      return freeDeliveryFrom(product.free_delivery_above, await brandPolicyOf(product.brand_id));
    },
  },
  PodComment: {
    like_count: (parent: any): number => (parent.likes ?? []).length,
    liked_by_me: (parent: any, _a: unknown, ctx: GraphQLContext): boolean => {
      const uid = ctx.user?.id;
      if (!uid) return false;
      return (parent.likes ?? []).some((x: string) => String(x) === uid);
    },
  },
  Query: {
    myPodMinAdvanceDays: (_p: unknown, _a: unknown, ctx: GraphQLContext) =>
      podMinAdvanceDaysFor(requireAuth(ctx).id),
    // Public: every Duncit website's home rail asks this with no session.
    websiteUpcomingPods: (_p: unknown, args: { limit?: number | null }) => websiteUpcomingPods(args.limit),
    websitePodPage: (_p: unknown, args: { club_slug: string; pod_slug: string }) => websitePodPage(args.club_slug, args.pod_slug),
    websitePodSitemap: () => websitePodSitemap(),
    adminFreeArrangementsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, POD_READ);
      return podFreeArrangementsService.table(args.query);
    },
    podRevokePreview: (_p: unknown, args: { pod_doc_id: string; venue_slot_id?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_WRITE);
      return podService.revokePreview(args.pod_doc_id, args.venue_slot_id);
    },
    podCancellationRisk: (_p: unknown, args: { pod_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, POD_READ);
      return podCancellationRisk(args.pod_doc_id);
    },
    podViewers: (
      _p: unknown,
      args: { pod_doc_id: string; page?: number | null; page_size?: number | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, POD_READ);
      return listPodViewers(args.pod_doc_id, args.page, args.page_size);
    },
    podDashboard: (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, POD_READ);
      return podDashboardService.load(args.days ?? 30);
    },
    // Public like the feed: the same visibility rules, applied in findNearbyPods.
    nearbyPods: async (_p: unknown, args: { input: NearbyPodsInput }, ctx: GraphQLContext) => {
      const rows = await findNearbyPods(args.input, { prime: (docs) => primePodRelations(ctx, docs) });
      throwIfClientGone(ctx);
      return rows;
    },
    pods: async (_p: unknown, args: { filter?: any }, ctx: GraphQLContext) => {
      const rows = await podService.list(args.filter, {
        includePendingApproval: canReviewPendingPods(ctx),
        includeHidden: canSeeHidden(ctx),
        // Every club, host and place for the whole page, in one read each and
        // in the same round trip as the club slugs. Without this the Pod field
        // resolvers below run once per row and the feed costs hundreds of
        // round trips.
        prime: (docs) => primePodRelations(ctx, docs),
      });
      // The feed is the slowest read there is, so it is also the one most likely
      // to outlive its caller. Stop here rather than resolving a field per row
      // for a socket that has already closed.
      throwIfClientGone(ctx);
      // A member's picks lead the discovery feed (pod.interests.ts).
      return rankPodsForViewer(ctx, args.filter, rows);
    },
    userJoinedPods: async (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => {
      // The same gate posts and stories answer through: a private account's
      // pods are for its owner and followers, and the refusal is an empty list.
      const viewerId = ctx.user?.id ?? null;
      if (!(await userService.canViewContent(args.user_id, viewerId))) return [];
      const rows = await podService.listJoinedBy(args.user_id);
      await primePodRelations(ctx, rows);
      return rows;
    },
    podsTable: async (
      _p: unknown,
      args: { query?: any; include_deleted?: boolean | null; lifecycle?: PodLifecycle | null },
      ctx: GraphQLContext
    ) => {
      const canReview = canReviewPendingPods(ctx);
      const page = await podService.table(args.query, {
        includePendingApproval: canReview,
        includeHidden: canSeeHidden(ctx),
        // Cancelled pods stay editable, so reviewers must be able to find them.
        // Filtering TO the cancelled bucket is that same request spelled out, so
        // it carries the same opt-in rather than quietly returning nothing.
        includeDeleted:
          canReadCancelledPods(ctx) &&
          (args.include_deleted === true || args.lifecycle === 'CANCELLED'),
        lifecycle: args.lifecycle ?? null,
      });
      throwIfClientGone(ctx);
      await primePodRelations(ctx, page.rows);
      return page;
    },
    myHostPods: async (_p: unknown, args: { from?: string | null; to?: string | null }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      const rows = await podService.listMyHostPods(user.id, { from: args.from, to: args.to });
      throwIfClientGone(ctx);
      await primePodRelations(ctx, rows);
      return rows;
    },
    myHostPodsTable: async (
      _p: unknown,
      args: { query?: any; statuses?: PodRowStatus[] | null; lifecycle?: PodLifecycle | null },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const page = await podService.tableMine(user.id, args.query, { statuses: args.statuses, lifecycle: args.lifecycle });
      throwIfClientGone(ctx);
      await primePodRelations(ctx, page.rows);
      return page;
    },
    pod: async (
      _p: unknown,
      args: { pod_doc_id: string; include_deleted?: boolean | null },
      ctx: GraphQLContext
    ) =>
      // Admin reviewers may open a cancelled pod's detail page (timeline shows
      // the Cancelled stage); everyone else keeps the soft-delete guarantee.
      podVisibleTo(
        await podService.getById(args.pod_doc_id, {
          includeDeleted: args.include_deleted === true && canReadCancelledPods(ctx),
        }),
        podReader(ctx)
      ),
    podBySlugs: async (
      _p: unknown,
      args: { club_slug: string; pod_slug: string },
      ctx: GraphQLContext
    ) => podVisibleTo(await podService.getBySlugs(args.club_slug, args.pod_slug), podReader(ctx)),
    podComments: async (_p: unknown, args: { pod_doc_id: string }) =>
      podService.listComments(args.pod_doc_id),
    activePodLocationIds: async () => podService.activeLocationIds(),
    coHostCandidates: async (
      _p: unknown,
      args: { sub_category_id: string; search?: string | null; pod_doc_id?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return coHostService.candidates(user.id, args);
    },
    myCoHostedPods: async (
      _p: unknown,
      args: { status?: 'PENDING' | 'ACCEPTED' | 'DECLINED' },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const docs = await coHostService.myCoHostedPods(user.id, args.status ?? 'ACCEPTED');
      const slugMap = await loadPodClubSlugMap(docs);
      return docs.map((d) => mapPodToPublic(d, slugMap));
    },
    myPodsWithCoHosts: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      const docs = await coHostService.myPodsWithCoHosts(user.id);
      const slugMap = await loadPodClubSlugMap(docs);
      return docs.map((d) => mapPodToPublic(d, slugMap));
    },
    podMediaBoard: async (_p: unknown, args: { pod_doc_id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return podMediaService.board(args.pod_doc_id, { id: user.id, isAdmin: isAdminCtx(ctx) });
    },
    hostPodDeleteImpact: async (
      _p: unknown,
      args: { pod_doc_id: string },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return podService.hostDeleteImpact(args.pod_doc_id, user.id);
    },
    podSpotLimits: async (
      _p: unknown,
      args: { pod_doc_id: string },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return podService.spotLimits(args.pod_doc_id, {
        id: user.id,
        roles: user.roles,
        isAdmin: isAdminCtx(ctx),
      });
    },
  },
  Mutation: {
    createPod: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_WRITE);
      return podService.create(args.input, { actorUserId: user.id, source: 'ADMIN' });
    },
    createPartnerPod: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return podService.createForPartner(user.id, args.input);
    },
    updatePod: async (
      _p: unknown,
      args: { pod_doc_id: string; input: any },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_WRITE);
      // Admins edit a pod at any stage — including a cancelled (soft-deleted)
      // one, which every other caller cannot even read.
      return podService.update(args.pod_doc_id, args.input, {
        actorUserId: user.id,
        source: 'ADMIN',
        includeDeleted: true,
      });
    },
    inviteCoHost: async (
      _p: unknown,
      args: { pod_doc_id: string; user_id: string },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const doc = await coHostService.invite(args.pod_doc_id, user.id, args.user_id);
      const slugMap = await loadPodClubSlugMap([doc]);
      return mapPodToPublic(doc, slugMap);
    },
    removeCoHost: async (
      _p: unknown,
      args: { pod_doc_id: string; user_id: string },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const doc = await coHostService.remove(args.pod_doc_id, user.id, args.user_id);
      const slugMap = await loadPodClubSlugMap([doc]);
      return mapPodToPublic(doc, slugMap);
    },
    respondToCoHostInvite: async (
      _p: unknown,
      args: { pod_doc_id: string; accept: boolean },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      const doc = await coHostService.respond(args.pod_doc_id, user.id, args.accept);
      const slugMap = await loadPodClubSlugMap([doc]);
      return mapPodToPublic(doc, slugMap);
    },
    hostUpdatePod: async (
      _p: unknown,
      args: { pod_doc_id: string; input: any },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return podService.hostUpdate(args.pod_doc_id, user.id, args.input);
    },
    hostResubmitPod: async (
      _p: unknown,
      args: { pod_doc_id: string; input: any },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return podService.hostResubmit(args.pod_doc_id, user.id, args.input);
    },
    hostDeletePod: async (
      _p: unknown,
      args: { pod_doc_id: string; reason_subject: string; reason_note?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return podService.hostRemove(args.pod_doc_id, user.id, args.reason_subject, args.reason_note);
    },
    addPodPartyMedia: async (
      _p: unknown,
      args: { pod_doc_id: string; media: any[] },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return podMediaService.add(args.pod_doc_id, { id: user.id, isAdmin: isAdminCtx(ctx) }, args.media);
    },
    removePodPartyMedia: async (
      _p: unknown,
      args: { pod_doc_id: string; url: string },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return podMediaService.remove(args.pod_doc_id, { id: user.id, isAdmin: isAdminCtx(ctx) }, args.url);
    },
    addPodStatus: async (
      _p: unknown,
      args: { pod_doc_id: string; media: any },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return podService.addStatus(args.pod_doc_id, user.id, args.media, isAdminCtx(ctx));
    },
    deletePod: async (_p: unknown, args: { pod_doc_id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_WRITE);
      await podService.remove(args.pod_doc_id, { actorUserId: user.id, source: 'ADMIN' });
      return true;
    },
    revokePodCancellation: async (
      _p: unknown,
      args: { pod_doc_id: string; venue_slot_id?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_WRITE);
      return podService.revokeCancellation(args.pod_doc_id, user.id, args.venue_slot_id);
    },
    setPodHidden: async (
      _p: unknown,
      args: { pod_doc_id: string; hidden: boolean; reason?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_WRITE);
      return podService.setHidden(args.pod_doc_id, args.hidden, args.reason, user.id);
    },
    setPodTestEvent: async (
      _p: unknown,
      args: { pod_doc_id: string; is_test: boolean },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_WRITE);
      return podService.setTestEvent(args.pod_doc_id, args.is_test, user.id);
    },
    // Open to everyone: a signed-in view is counted against its viewer, any
    // other one against the pod's anonymous row (pod.views).
    incrementPodHits: async (_p: unknown, args: { pod_doc_id: string }, ctx: GraphQLContext) =>
      podService.incrementHits(args.pod_doc_id, ctx.user?.id ?? null),
    togglePodLike: async (
      _p: unknown,
      args: { pod_doc_id: string },
      ctx: GraphQLContext
    ) => {
      const u = requireAuth(ctx);
      return podService.toggleLike(args.pod_doc_id, u.id);
    },
    addPodComment: async (
      _p: unknown,
      args: { pod_doc_id: string; text: string },
      ctx: GraphQLContext
    ) => {
      const u = requireAuth(ctx);
      return podService.addComment(args.pod_doc_id, u.id, args.text);
    },
    togglePodCommentLike: async (
      _p: unknown,
      args: { pod_doc_id: string; comment_id: string },
      ctx: GraphQLContext
    ) => {
      const u = requireAuth(ctx);
      return podService.toggleCommentLike(args.pod_doc_id, args.comment_id, u.id);
    },
    deletePodComment: async (
      _p: unknown,
      args: { pod_doc_id: string; comment_id: string },
      ctx: GraphQLContext
    ) => {
      const u = requireAuth(ctx);
      return podService.deleteComment(
        args.pod_doc_id,
        args.comment_id,
        u.id,
        isAdminCtx(ctx)
      );
    },
    generateMeetingLink: async (
      _p: unknown,
      args: { platform: string; title: string; start: string; end?: string | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return podService.generateMeetingLink(args);
    },
  },
};
