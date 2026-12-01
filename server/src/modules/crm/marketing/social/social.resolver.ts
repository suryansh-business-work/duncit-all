import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { completePending, pendingConnection } from './social.connect.pending';
import { socialService } from './social.service';
import { socialPostsMedia } from './social.postMedia';
import { socialSetupGuide } from './social.setupGuide';
import type { SocialAnalyticsInput } from './social.analytics';
import type { SocialConnectReturn, SocialProvider, SocialReviewStatus } from './social.types';

/** Same gate as the rest of the marketing console. */
/** Who connects accounts, changes their owners and reads the app's callback URL. */
const ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];
/** An editor reads the accounts and their posts, syncs them and works the comments. */
const EDITOR_ROLES = [...ROLES, 'MARKETING_EDITOR'];

type Ctx = GraphQLContext;

export const socialResolvers = {
  Query: {
    socialProviders: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialService.providers();
    },
    socialRedirectUri: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, ROLES);
      return socialService.redirectUri();
    },
    // Whoever connects accounts; it names the callback URL, as socialRedirectUri does.
    socialSetupGuide: (_p: unknown, args: { provider: SocialProvider }, ctx: Ctx) => {
      requireRole(ctx, ROLES);
      return socialSetupGuide(args.provider);
    },
    socialAccounts: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialService.accounts();
    },
    socialAnalytics: (_p: unknown, args: { input: SocialAnalyticsInput }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialService.analytics(args.input);
    },
    socialPostsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialService.postsTable(args.query);
    },
    socialCommentsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialService.commentsTable(args.query);
    },
    socialPost: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialService.postDetail(args.id);
    },
    // Whoever may open a post may see its pictures (the MCP media tools read through this).
    socialPostsMedia: (_p: unknown, args: { ids: string[]; refresh?: boolean | null }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialPostsMedia(args.ids, Boolean(args.refresh));
    },
    // Only whoever connects (and only the one who started this grant — checked inside).
    socialPendingConnection: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      const user = requireRole(ctx, ROLES);
      return pendingConnection(args.id, user.id);
    },
  },
  Mutation: {
    socialConnectUrl: (
      _p: unknown,
      args: { provider: SocialProvider; return_to: SocialConnectReturn; app_id?: string | null; reconnect?: boolean | null },
      ctx: Ctx
    ) => {
      const user = requireRole(ctx, ROLES);
      return socialService.connectUrl(args.provider, user.id, args.return_to, args.app_id, Boolean(args.reconnect));
    },
    completeSocialConnection: (_p: unknown, args: { id: string; account_keys: string[] }, ctx: Ctx) => {
      const user = requireRole(ctx, ROLES);
      return completePending(args.id, user.id, args.account_keys);
    },
    syncSocialAccount: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialService.sync(args.id);
    },
    disconnectSocialAccount: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, ROLES);
      return socialService.disconnect(args.id);
    },
    setSocialAccountOwner: (
      _p: unknown,
      args: { id: string; owner_user_id?: string | null; team_user_ids?: string[] | null },
      ctx: Ctx
    ) => {
      requireRole(ctx, ROLES);
      return socialService.setOwner(args.id, args.owner_user_id, args.team_user_ids);
    },
    analyzeSocialComments: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialService.analyze();
    },
    reviewSocialComment: (_p: unknown, args: { id: string; status: SocialReviewStatus }, ctx: Ctx) => {
      const user = requireRole(ctx, EDITOR_ROLES);
      return socialService.review(args.id, args.status, user.id);
    },
    analyzeSocialPost: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialService.analyzePost(args.id);
    },
    socialInsights: (_p: unknown, args: { input: SocialAnalyticsInput }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialService.insights(args.input);
    },
  },
};
