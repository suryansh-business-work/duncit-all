import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { AppBuildApp, AppBuildPlatform } from './appBuild.model';
import {
  appStoreCategories,
  getStoreListing,
  publicAppScreenshots,
  pubStoreListing,
  updateStoreListing,
} from './storeListing.service';
import { publishStoreListing } from './storeListing.publish';
import { storeAssetPlan, syncStoreAssets } from './storeAssets.sync';

// The listing feeds the store pushes, which are a Tech-portal capability.
const LISTING_MANAGE = ['SUPER_ADMIN', 'TECH_MANAGER'];

/** Which listing: left out, the member app's original one, as every older client means. */
interface ListingScope {
  app?: AppBuildApp | null;
  platform?: AppBuildPlatform | null;
}

export const storeListingResolvers = {
  Query: {
    storeListing: async (_p: unknown, args: ListingScope, ctx: GraphQLContext) => {
      requireRole(ctx, LISTING_MANAGE);
      return pubStoreListing(await getStoreListing(args.app ?? 'DUNCIT', args.platform));
    },
    storeAssetPlan: (_p: unknown, args: { app: AppBuildApp; platform: AppBuildPlatform }, ctx: GraphQLContext) => {
      requireRole(ctx, LISTING_MANAGE);
      return storeAssetPlan(args.app, args.platform);
    },
    appStoreCategories: (_p: unknown, args: Pick<ListingScope, 'app'>, ctx: GraphQLContext) => {
      requireRole(ctx, LISTING_MANAGE);
      return appStoreCategories(args.app ?? 'DUNCIT');
    },
    // Public: the websites read it at build time, and the stores already show these images.
    appScreenshots: () => publicAppScreenshots(),
  },
  Mutation: {
    updateStoreListing: async (
      _p: unknown,
      args: ListingScope & { input: Record<string, unknown> },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, LISTING_MANAGE);
      return pubStoreListing(
        await updateStoreListing(args.input, user.email ?? user.id, args.app ?? 'DUNCIT', args.platform)
      );
    },
    syncStoreAssets: (
      _p: unknown,
      args: { app: AppBuildApp; platform: AppBuildPlatform; send: boolean },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, LISTING_MANAGE);
      return syncStoreAssets(args.app, args.platform, args.send, user.email ?? user.id);
    },
    publishStoreListing: (
      _p: unknown,
      args: { app: AppBuildApp; platform: AppBuildPlatform },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, LISTING_MANAGE);
      return publishStoreListing(args.app, args.platform, user.email ?? user.id);
    },
  },
};
