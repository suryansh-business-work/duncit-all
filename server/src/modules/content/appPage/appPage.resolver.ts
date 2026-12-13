import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { validate } from '@utils/validate';
import { isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { tutorialEngagementService } from '@modules/support/tutorial/tutorialEngagement.service';
import { isAppPageAppId } from './appPage.apps';
import { APP_PAGE_ROLES } from './appPage.access';
import { appPageService } from './appPage.service';
import { appPageInputSchema } from './appPage.validator';

const NO_VIDEOS = { rows: [], total: 0, total_views: 0 };

export const appPageResolvers = {
  Query: {
    appPages: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, APP_PAGE_ROLES);
      return appPageService.list();
    },
    // Public — duncit.com/apps/<id> loads it with no sign-in.
    publicAppPage: (_p: unknown, args: { app_id: string }) => appPageService.publicPage(args.app_id),
    // Public, with the signed-in member's own flags — so never response-cached.
    publicAppVideos: async (_p: unknown, args: { app_id: string; page?: number | null; page_size?: number | null }, ctx: GraphQLContext) => {
      if (!isAppPageAppId(args.app_id) || !(await isFeatureEnabled(SUPPORT_FLAG.TUTORIALS))) return NO_VIDEOS;
      return tutorialEngagementService.appVideos(ctx.user?.id ?? null, args.app_id, args.page, args.page_size);
    },
  },
  Mutation: {
    saveAppPage: async (_p: unknown, args: { app_id: string; input: unknown }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, APP_PAGE_ROLES);
      return appPageService.save(args.app_id, await validate(appPageInputSchema, args.input), actor.id);
    },
  },
};
