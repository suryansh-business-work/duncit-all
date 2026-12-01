import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { callerEnvironment } from '@modules/ai/askBot/askBot.links';
import type { TrackedWebsite } from './googleAnalytics.model';
import { googleAnalyticsService, type GoogleAnalyticsSiteInput } from './googleAnalytics.service';

// The Analytics console's staff, whose screen this is. Tech keeps its access:
// the page was Tech's until it moved, and an open tab of it still asks here.
const TAG_MANAGE = ['SUPER_ADMIN', 'ANALYTICS_MANAGER', 'TECH_MANAGER'];

export const googleAnalyticsResolvers = {
  Query: {
    googleAnalyticsSites: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, TAG_MANAGE);
      return googleAnalyticsService.list();
    },
    googleAnalyticsConnection: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, TAG_MANAGE);
      return googleAnalyticsService.connection(callerEnvironment(ctx.req));
    },
    // Public on purpose: a signed-out visitor's page load is what asks for it.
    googleAnalyticsTag: (_p: unknown, args: { site: TrackedWebsite }) => googleAnalyticsService.tag(args.site),
  },
  Mutation: {
    saveGoogleAnalyticsSite: (_p: unknown, args: { input: GoogleAnalyticsSiteInput }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, TAG_MANAGE);
      return googleAnalyticsService.save(args.input, user.id);
    },
    deleteGoogleAnalyticsSite: (_p: unknown, args: { site: TrackedWebsite }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, TAG_MANAGE);
      return googleAnalyticsService.remove(args.site, user.id);
    },
  },
};
