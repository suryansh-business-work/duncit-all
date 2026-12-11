import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { installedVersions } from './installedVersions';
import { canNotify, notifyOutdatedAppUsers, recentUpdateNotices, type UpdateNoticeInput } from './notifyOutdated';
import { storePresence } from './storePresence';

// The same gate as the rest of Mobile Applications.
const MOBILE_MANAGE = ['SUPER_ADMIN', 'TECH_MANAGER'];

interface PlatformArgs {
  app: AppBuildApp;
  platform: AppBuildPlatform;
  refresh?: boolean | null;
}

export const mobileInstallResolvers = {
  Query: {
    mobileStorePresence: (_p: unknown, args: PlatformArgs, ctx: GraphQLContext) => {
      requireRole(ctx, MOBILE_MANAGE);
      return storePresence(args.app, args.platform, Boolean(args.refresh));
    },
    installedAppVersions: async (_p: unknown, args: PlatformArgs & { active_days?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, MOBILE_MANAGE);
      const [versions, recent] = await Promise.all([
        installedVersions(args.app, args.platform, args.active_days, Boolean(args.refresh)),
        recentUpdateNotices(args.app, args.platform),
      ]);
      return { ...versions, can_notify: canNotify(args.app), recent_notices: recent };
    },
  },
  Mutation: {
    notifyOutdatedAppUsers: (_p: unknown, args: PlatformArgs & { input: UpdateNoticeInput }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, MOBILE_MANAGE);
      return notifyOutdatedAppUsers(args.app, args.platform, args.input, user);
    },
  },
};
