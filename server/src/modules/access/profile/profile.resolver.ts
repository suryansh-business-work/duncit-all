import { Types } from 'mongoose';
import { userService } from '@modules/access/user/user.service';
import { PostModel } from '@modules/engagement/post/post.model';
import { hasBlocked } from '@modules/access/block/userBlock.model';
import { USER_SCHEMA_FLAGS } from '@modules/access/user/user.featureFlags';
import {
  updateMyProfileSchema,
  petProfileSchema,
  interestCategoryIdsSchema,
} from './profile.validator';
import { validate } from '@utils/validate';
import { assertEligibleDob } from '@utils/age';
import type { GraphQLContext } from '@context';

/**
 * The @handle to render for a profile.
 *
 * Accounts now STORE one (profile.username, minted at signup). The derivation
 * below is only what an account created before that field existed reads as
 * until `migrate:usernames` has run — deterministic and unique because it
 * ends in the id's own tail, so a follow list never shows two blank handles.
 */
function displayUsername(u: any): string {
  if (u.username) return String(u.username);
  const base = String(u.first_name || u.full_name || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const suffix = String(u.user_id ?? '').slice(-4);
  return `${base || 'user'}${suffix}`;
}

// Shape a public profile and apply privacy. A PRIVATE profile hides its
// bio/city/zone (and, via can_view_content, its posts/stories) from anyone who
// is not the owner or a follower. Name + avatar always stay visible.
/**
 * Both directions of the pair, as seen from the viewer. The viewer→user half
 * drives the Follow button; the user→viewer half is what turns it into Follow
 * Back and what lets the profile answer an open ask.
 */
interface ViewerRelation {
  isFollowing: boolean;
  hasRequested: boolean;
  followsViewer: boolean;
  inboundRequestId: string | null;
  /** The viewer has blocked this user: nothing past the name and avatar shows. */
  blocked?: boolean;
}

function toPublicProfile(u: any, viewerId: string | null, rel: ViewerRelation) {
  const { isFollowing, hasRequested } = rel;
  const isPrivate = (u.profile_visibility ?? 'PUBLIC') === 'PRIVATE';
  const isOwner = !!viewerId && viewerId === u.user_id;
  const canView = !rel.blocked && (isOwner || !isPrivate || isFollowing);
  // A pending request grants nothing — it only changes the button. Following
  // still wins outright so an accepted follow can never read as REQUESTED.
  const requested = !isFollowing && hasRequested;
  return {
    user_id: u.user_id,
    username: displayUsername(u),
    full_name: u.full_name ?? `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim(),
    first_name: u.first_name ?? null,
    last_name: u.last_name ?? null,
    profile_photo: u.profile_photo ?? null,
    bio: canView ? (u.bio ?? null) : null,
    city: canView ? (u.city ?? null) : null,
    zone: canView ? (u.zone ?? null) : null,
    followers_count: u.followers_count ?? 0,
    following_count: u.following_count ?? 0,
    is_private: isPrivate,
    is_following: isFollowing,
    follow_status: followStatusOf(isFollowing, requested),
    follows_viewer: rel.followsViewer,
    inbound_request_id: rel.inboundRequestId,
    can_view_content: canView,
    // The HOST role is granted on approval, so it is the one fact a profile
    // page needs to offer a "their pods" tab — the Host record itself stays
    // behind the admin-only hostByUser.
    is_host: (u.roles ?? []).includes('HOST'),
  };
}

/** The button's three states from the two facts that decide it. Extracted so
 * the ordering (following beats requested) lives in exactly one place. */
function followStatusOf(isFollowing: boolean, requested: boolean) {
  if (isFollowing) return 'FOLLOWING';
  return requested ? 'REQUESTED' : 'NONE';
}

/**
 * The flat shape `toPublicProfile` reads, straight off a lean user document.
 *
 * `userService.getById` builds the same names through `toPublic`, which also
 * loads seven relation lists per user — the follow lists pay that per row.
 * A list that only needs the public card (the contacts radar) reads the
 * documents in one query and shapes them here instead.
 */
function flatPublicFields(doc: any, relationRoles: readonly string[] = []) {
  // A row not yet migrated off the flat legacy fields still carries them while
  // dualWrite is on — the same fallback `toPublic` reads.
  const legacy = USER_SCHEMA_FLAGS.dualWrite ? doc : {};
  const profile = doc.profile ?? {};
  const counters = doc.counters ?? {};
  const metadata = doc.metadata ?? {};
  return {
    user_id: String(doc._id),
    username: profile.username ?? null,
    first_name: profile.first_name ?? legacy.first_name ?? null,
    last_name: profile.last_name ?? legacy.last_name ?? null,
    profile_photo: profile.profile_photo ?? legacy.profile_photo ?? null,
    bio: profile.bio ?? legacy.bio ?? null,
    city: profile.city ?? legacy.city ?? null,
    zone: profile.zone ?? legacy.zone ?? null,
    followers_count: counters.followers_count ?? 0,
    following_count: counters.following_count ?? 0,
    profile_visibility: metadata.profile_visibility ?? 'PUBLIC',
    // The role relation wins; the metadata copy is what a row with no relation
    // rows reads — the same precedence as `toPublic`.
    roles: relationRoles.length ? relationRoles : (metadata.role_keys ?? legacy.roles ?? []),
  };
}

/** The viewer's side of every edge, fetched once for a whole list. */
async function viewerRelations(viewerId: string | null) {
  if (!viewerId) {
    return {
      following: new Set<string>(),
      requested: new Set<string>(),
      followers: new Set<string>(),
      inbound: new Map<string, string>(),
    };
  }
  const [following, requested, followers, inbound] = await Promise.all([
    userService.listFollowingUserIds(viewerId).then((r) => new Set(r)),
    userService.listRequestedUserIds(viewerId).then((r) => new Set(r)),
    userService.listFollowerUserIds(viewerId).then((r) => new Set(r)),
    userService
      .listPendingFollowRequests(viewerId)
      .then((rows) => new Map(rows.map((r) => [r.requester_id, r.id]))),
  ]);
  return { following, requested, followers, inbound };
}

/**
 * Public profiles for user documents already in hand — the same privacy
 * shaping as `mapPublicProfiles`, without a per-id read. Order is preserved.
 */
export async function publicProfilesFromDocs(
  docs: readonly any[],
  viewerId: string | null,
  rolesByUser: ReadonlyMap<string, readonly string[]> = new Map()
) {
  if (docs.length === 0) return [];
  const rel = await viewerRelations(viewerId);
  return docs.map((doc) => {
    const u = flatPublicFields(doc, rolesByUser.get(String(doc._id)));
    return toPublicProfile(u, viewerId, {
      isFollowing: rel.following.has(u.user_id),
      hasRequested: rel.requested.has(u.user_id),
      followsViewer: rel.followers.has(u.user_id),
      inboundRequestId: rel.inbound.get(u.user_id) ?? null,
    });
  });
}

// Resolve a list of user ids to public profiles, tagging which ones the viewer
// already follows (drives the Follow/Following button in the follow lists).
export async function mapPublicProfiles(ids: string[], viewerId: string | null) {
  const clean = ids.filter(Boolean);
  if (clean.length === 0) return [];
  // Two reads for the whole list, then the viewer's edges once — never a
  // per-row lookup. Order (and any repeat) follows `ids`; a missing user drops.
  const { docs, rolesByUser } = await userService.listPublicCardSources(clean);
  const byId = new Map(docs.map((doc: any) => [String(doc._id), doc]));
  const ordered = clean.map((id) => byId.get(id)).filter(Boolean);
  return publicProfilesFromDocs(ordered, viewerId, rolesByUser);
}

/** Permanent posts on the account — what the profile grid lists (stories, and
 * legacy rows with no kind, follow the post service's own rule). */
async function countPosts(userId: string): Promise<number> {
  if (!Types.ObjectId.isValid(userId)) return 0;
  return PostModel.countDocuments({ author_id: new Types.ObjectId(userId), kind: { $ne: 'STORY' } });
}

export const profileResolvers = {
  PublicProfile: {
    // Set by publicUserProfile; anywhere else it is looked up only when a
    // client actually asks for it, so the follow lists pay nothing for it.
    blocked_by_viewer: (
      parent: { user_id: string; blocked_by_viewer?: boolean },
      _a: unknown,
      ctx: GraphQLContext
    ) => parent.blocked_by_viewer ?? hasBlocked(ctx.user?.id ?? null, parent.user_id),
  },
  Query: {
    me: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      // A console sign-in that still owes the Security Verification screen is
      // not a session, but the console reads `me` to know whose it is — a null
      // here would read as "signed out" and pop the recovery dialog over the
      // screen. It is the one query a pending token may make, and it answers
      // only about the caller's own account.
      const id = ctx.user?.id ?? ctx.portalSecurity?.userId;
      if (!id) return null;
      return userService.me(id);
    },
    mySavedPods: async (
      _p: unknown,
      args: { search?: string | null; category_id?: string | null; sort?: string | null },
      ctx: GraphQLContext
    ) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.listSavedPods(ctx.user.id, {
        search: args.search,
        categoryId: args.category_id,
        sort: args.sort,
      });
    },
    publicUsersByIds: async (_p: unknown, args: { user_ids: string[] }, ctx: GraphQLContext) =>
      mapPublicProfiles(args.user_ids ?? [], ctx.user?.id ?? null),
    publicUserProfile: async (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => {
      // Handle first, id second — see userService.getByHandle.
      const u = await userService.getByHandle(args.user_id).catch(() => null);
      if (!u) return null;
      const viewerId = ctx.user?.id ?? null;
      const [status, followsViewer, inboundRequestId, blocksViewer, blockedByViewer, postsCount] = await Promise.all([
        userService.followStatus(viewerId, u.user_id),
        viewerId ? userService.isFollowing(u.user_id, viewerId) : false,
        viewerId ? userService.pendingFollowRequestId(u.user_id, viewerId) : null,
        viewerId ? hasBlocked(u.user_id, viewerId) : false,
        hasBlocked(viewerId, u.user_id),
        countPosts(u.user_id),
      ]);
      // Someone who blocked the viewer reads as an account that is not there —
      // "you have been blocked" is not something a blocker owes anyone.
      if (blocksViewer) return null;
      const profile = toPublicProfile(u, viewerId, {
        isFollowing: status === 'FOLLOWING',
        hasRequested: status === 'REQUESTED',
        followsViewer,
        inboundRequestId,
        blocked: blockedByViewer,
      });
      return { ...profile, blocked_by_viewer: blockedByViewer, posts_count: postsCount };
    },
    usernameAvailability: async (
      _p: unknown,
      args: { username: string },
      ctx: GraphQLContext
    ) => userService.usernameAvailability(args.username, ctx.user?.id ?? null),
    followersOf: async (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => {
      const ids = await userService.listFollowerUserIds(args.user_id);
      return mapPublicProfiles(ids, ctx.user?.id ?? null);
    },
    followingOf: async (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => {
      const ids = await userService.listFollowingUserIds(args.user_id);
      return mapPublicProfiles(ids, ctx.user?.id ?? null);
    },
    myFollowRequests: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      if (!ctx.user) return [];
      const rows = await userService.listPendingFollowRequests(ctx.user.id);
      const profiles = await mapPublicProfiles(
        rows.map((r) => r.requester_id),
        ctx.user.id
      );
      const byId = new Map(profiles.map((p: any) => [p.user_id, p]));
      // A requester whose account has since gone is dropped rather than rendered
      // as an un-answerable row.
      return rows
        .filter((r) => byId.has(r.requester_id))
        .map((r) => ({
          id: r.id,
          requester: byId.get(r.requester_id),
          status: r.status,
          created_at: r.created_at,
        }));
    },
  },
  Mutation: {
    updateMyProfile: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      const data = await validate(updateMyProfileSchema, args.input);
      // Same admin-configured age gate as signup — a profile edit must not be a
      // way around it. An omitted/empty dob means "unchanged" and is skipped,
      // and so is a resubmission of the date already on file (raising the
      // minimum must not lock an existing account out of its own profile).
      const current = data.dob ? await userService.me(ctx.user.id) : null;
      await assertEligibleDob(data.dob, current?.dob);
      return userService.updateMyProfile(ctx.user.id, data);
    },
    setMyUsername: async (_p: unknown, args: { username: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.setMyUsername(ctx.user.id, args.username);
    },
    updateMyProfileVisibility: async (
      _p: unknown,
      args: { visibility: 'PUBLIC' | 'PRIVATE' },
      ctx: GraphQLContext
    ) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.updateMyProfileVisibility(ctx.user.id, args.visibility);
    },
    setMySelectedLocation: async (
      _p: unknown,
      args: { location_id?: string | null; zone_name?: string | null },
      ctx: GraphQLContext
    ) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.setMySelectedLocation(ctx.user.id, args.location_id ?? null, args.zone_name ?? null);
    },
    setMyLocale: async (_p: unknown, args: { locale: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.setMyLocale(ctx.user.id, args.locale);
    },
    requestEmailVerificationOtp: async (_p: unknown, _args: unknown, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.requestEmailVerificationOtp(ctx.user.id);
    },
    verifyEmailVerificationOtp: async (_p: unknown, args: { otp: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.verifyEmailVerificationOtp(ctx.user.id, args.otp);
    },
    updateMyPetProfile: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      const data = await validate(petProfileSchema, args.input);
      return userService.updateMyPetProfile(ctx.user.id, data);
    },
    updateMyInterests: async (_p: unknown, args: { category_ids: unknown }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      const categoryIds = await validate(interestCategoryIdsSchema, args.category_ids);
      return userService.updateMyInterests(ctx.user.id, categoryIds as string[]);
    },
    toggleSavedPod: async (_p: unknown, args: { pod_doc_id: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.toggleSavedPod(ctx.user.id, args.pod_doc_id);
    },
    followPod: async (_p: unknown, args: { pod_id: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.followPod(ctx.user.id, args.pod_id);
    },
    unfollowPod: async (_p: unknown, args: { pod_id: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.unfollowPod(ctx.user.id, args.pod_id);
    },
    followClub: async (_p: unknown, args: { club_id: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.followClub(ctx.user.id, args.club_id);
    },
    unfollowClub: async (_p: unknown, args: { club_id: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.unfollowClub(ctx.user.id, args.club_id);
    },
    followUser: async (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.followUser(ctx.user.id, args.user_id);
    },
    unfollowUser: async (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.unfollowUser(ctx.user.id, args.user_id);
    },
    acceptFollowRequest: async (_p: unknown, args: { request_id: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.acceptFollowRequest(ctx.user.id, args.request_id);
    },
    rejectFollowRequest: async (_p: unknown, args: { request_id: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.rejectFollowRequest(ctx.user.id, args.request_id);
    },
    cancelFollowRequest: async (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => {
      if (!ctx.user) {
        const { GraphQLError } = await import('graphql');
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      return userService.cancelFollowRequest(ctx.user.id, args.user_id);
    },
  },
};
