import type { GraphQLContext } from '@context';
import { readScope, requireRole } from '@middleware/rbac';
import { liveUsersDashboard } from './liveUsers.dashboard';
import { liveFilterSchema, parseOrRefuse, type LiveFilterInput } from './liveLink.input';
import { LIVE_READ_ROLES, LIVE_SHARE_ROLES, liveLinkService } from './liveLink.service';

/**
 * Admin > User Management > Real-Time Dashboard, its share links, and the
 * MCP tools generated from the signed-in fields. Roles are checked before any
 * argument is read. The three token fields (link info, unlock, shared reading)
 * are the only public ones: the token is the key, a shared reading only holds
 * totals, and they are kept off MCP (catalog/denylist.ts).
 */

const filterOf = (raw: unknown): LiveFilterInput => parseOrRefuse(liveFilterSchema, raw ?? {});

export const liveUsersResolvers = {
  Query: {
    liveUsersDashboard: (_p: unknown, args: { filter?: unknown }, ctx: GraphQLContext) => {
      requireRole(ctx, LIVE_READ_ROLES);
      return liveUsersDashboard(filterOf(args.filter), readScope(ctx));
    },
    liveDashboardLinks: (_p: unknown, _args: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, LIVE_SHARE_ROLES);
      return liveLinkService.list();
    },
    liveDashboardLinkInfo: (_p: unknown, args: { token: string }) => liveLinkService.info(args.token),
    sharedLiveUsersDashboard: async (_p: unknown, args: { token: string; pass?: string | null; filter?: unknown }, ctx: GraphQLContext) => {
      const link = await liveLinkService.open(args.token, args.pass, ctx.user ?? null);
      // The viewer may change the filters; without any, the link's own apply.
      const saved = link.filter;
      const filter = args.filter
        ? filterOf(args.filter)
        : filterOf({ range: saved.range, country: saved.country, state: saved.state, location_id: saved.location_id, platform: saved.platform });
      // Shared readings are always platform-wide: links are only made by readers who see the whole platform.
      return liveUsersDashboard(filter, null);
    },
  },
  Mutation: {
    createLiveDashboardLink: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, LIVE_SHARE_ROLES);
      return liveLinkService.create(args.input, user);
    },
    revokeLiveDashboardLink: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, LIVE_SHARE_ROLES);
      return liveLinkService.revoke(args.id, user);
    },
    unlockLiveDashboard: (_p: unknown, args: { token: string; password: string }, ctx: GraphQLContext) =>
      liveLinkService.unlock(args.token, args.password, ctx.req?.ip ?? 'unknown'),
  },
};
