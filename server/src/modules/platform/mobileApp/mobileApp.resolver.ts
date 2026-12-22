import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import type { MobileReleaseTarget } from '@modules/platform/appBuild/appRegistry';
import type { ReleaseStore } from '@modules/platform/appBuild/storeRelease.model';
import { mobileAppAuditTable } from './mobileApp.audit';
import { mobileAppConfig } from './mobileApp.config';
import {
  checkMobileVisibility,
  confirmMobileDistribution,
  updateMobileDistribution,
  type MobileDistributionInput,
} from './mobileApp.distribution';
import { mobileApp, mobileApps, testMobileConnection } from './mobileApp.service';
import { mobileAppState, pubMobileAppState } from './mobileApp.state';
import { applyMobileOwnership, mobileOwnershipReport } from './ownership';
import { studioApps } from './studioApps';
import { recordStoreDeclaration, type DeclarationInput } from './declarations';
import { setMobileAvailability } from './availability';
import type { MobileAvailability } from './mobileApp.model';
import { latestReleasePreflight, releasePreflight } from './preflight';
import { storeChecklist } from './storeChecklist';
import { storeStatusTable } from './storeStatus';
import { changePlayRollout, mobileReleaseHistory, type RolloutInput } from './releaseHistory';
import { addTestFlightBuildToGroup, disableTestFlightPublicLink, testFlight } from './testflight';

// The whole workspace is the Tech portal's, under the same gate as the builds
// and the releases it manages.
const MOBILE_MANAGE = ['SUPER_ADMIN', 'TECH_MANAGER'];

interface AppArgs {
  app: AppBuildApp;
}
interface PlatformArgs extends AppArgs {
  platform: AppBuildPlatform;
}

/** Who is asking, as the audit trail names them — refused unless they may manage the applications. */
function actor(ctx: GraphQLContext): string {
  const user = requireRole(ctx, MOBILE_MANAGE);
  return user.email ?? user.id;
}

export const mobileAppResolvers = {
  Query: {
    // Public: the store pages the apps and websites link to, nothing more.
    studioApps: () => studioApps(),
    mobileApps: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      actor(ctx);
      return mobileApps();
    },
    mobileApp: (_p: unknown, args: AppArgs, ctx: GraphQLContext) => {
      actor(ctx);
      return mobileApp(args.app);
    },
    mobileAppConfig: (_p: unknown, args: AppArgs, ctx: GraphQLContext) => {
      actor(ctx);
      return mobileAppConfig(args.app);
    },
    mobileDistribution: async (_p: unknown, args: PlatformArgs, ctx: GraphQLContext) => {
      actor(ctx);
      return pubMobileAppState(await mobileAppState(args.app, args.platform));
    },
    releasePreflight: (_p: unknown, args: { build_id: string; target: MobileReleaseTarget }, ctx: GraphQLContext) => {
      actor(ctx);
      return releasePreflight(args.build_id, args.target);
    },
    storeChecklist: (_p: unknown, args: PlatformArgs, ctx: GraphQLContext) => {
      actor(ctx);
      return storeChecklist(args.app, args.platform);
    },
    storeStatusTable: (_p: unknown, args: { refresh?: boolean }, ctx: GraphQLContext) => {
      actor(ctx);
      return storeStatusTable(args.refresh === true);
    },
    latestReleasePreflight: (_p: unknown, args: AppArgs & { store: ReleaseStore }, ctx: GraphQLContext) => {
      actor(ctx);
      return latestReleasePreflight(args.app, args.store);
    },
    mobileReleaseHistory: (_p: unknown, args: PlatformArgs, ctx: GraphQLContext) => {
      actor(ctx);
      return mobileReleaseHistory(args.app, args.platform);
    },
    testFlight: (_p: unknown, args: AppArgs, ctx: GraphQLContext) => {
      actor(ctx);
      return testFlight(args.app);
    },
    mobileAppAuditTable: (_p: unknown, args: AppArgs & { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      actor(ctx);
      return mobileAppAuditTable(args.app, args.query);
    },
    mobileOwnershipReport: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      actor(ctx);
      return mobileOwnershipReport();
    },
  },
  // A check that left its fix out answers with an empty one: the field is not nullable.
  ReleaseCheck: { fix: (check: { fix?: string }) => check.fix ?? '' },
  StoreDeclarations: {
    content_rating_at: (d: { content_rating_at: Date | null }) => d.content_rating_at?.toISOString() ?? null,
    data_safety_at: (d: { data_safety_at: Date | null }) => d.data_safety_at?.toISOString() ?? null,
  },
  Mutation: {
    setMobileAvailability: async (_p: unknown, args: PlatformArgs & { availability: MobileAvailability }, ctx: GraphQLContext) => {
      await setMobileAvailability(args.app, args.platform, args.availability, actor(ctx));
      return mobileApp(args.app);
    },
    recordStoreDeclaration: async (_p: unknown, args: AppArgs & DeclarationInput, ctx: GraphQLContext) => {
      const by = actor(ctx);
      await recordStoreDeclaration(args.app, { key: args.key, done: args.done, ad_id: args.ad_id }, by);
      return storeChecklist(args.app, 'ANDROID');
    },
    updateMobileDistribution: async (
      _p: unknown,
      args: PlatformArgs & { input: MobileDistributionInput },
      ctx: GraphQLContext
    ) => {
      const by = actor(ctx);
      return pubMobileAppState(await updateMobileDistribution(args.app, args.platform, args.input, by));
    },
    confirmMobileDistribution: async (_p: unknown, args: PlatformArgs & { note?: string | null }, ctx: GraphQLContext) => {
      const by = actor(ctx);
      return pubMobileAppState(await confirmMobileDistribution(args.app, args.platform, args.note ?? '', by));
    },
    checkMobileVisibility: async (_p: unknown, args: PlatformArgs, ctx: GraphQLContext) => {
      const by = actor(ctx);
      return pubMobileAppState(await checkMobileVisibility(args.app, args.platform, by));
    },
    testMobileConnection: (_p: unknown, args: PlatformArgs, ctx: GraphQLContext) =>
      testMobileConnection(args.app, args.platform, actor(ctx)),
    changePlayRollout: (_p: unknown, args: AppArgs & RolloutInput, ctx: GraphQLContext) =>
      changePlayRollout(args.app, { action: args.action, rollout_pct: args.rollout_pct }, actor(ctx)),
    addTestFlightBuildToGroup: (_p: unknown, args: AppArgs & { build_id: string; group_id: string }, ctx: GraphQLContext) =>
      addTestFlightBuildToGroup(args.app, args.build_id, args.group_id, actor(ctx)),
    disableTestFlightPublicLink: (_p: unknown, args: AppArgs & { group_id: string }, ctx: GraphQLContext) =>
      disableTestFlightPublicLink(args.app, args.group_id, actor(ctx)),
    applyMobileOwnership: (_p: unknown, _a: unknown, ctx: GraphQLContext) => applyMobileOwnership(actor(ctx)),
  },
};
