import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { callerEnvironment } from '@modules/ai/askBot/askBot.links';
import { ANALYTICS_ROLES } from '../entity/entityAnalytics.resolver';
import type { AppInsightStore } from '../appInsights/appInsights.metrics';
import type { IAppInsightSyncLog } from '../appInsights/appInsights.model';
import type { AnalyticsGranularity } from '../entity/window';
import { DOWNLOAD_PLATFORMS, type DownloadPlatform } from './appDownloads.coverage';
import { requestedRange } from './appDownloads.days';
import { downloadDays, paging } from './appDownloads.daily';
import { downloadSummary, todayDownloads } from './appDownloads.summary';
import { downloadTrends } from './appDownloads.trends';
import { platformBreakdown } from './appDownloads.breakdown';
import { downloadConversion } from './appDownloads.conversion';
import { downloadSyncLogs, integrationStatus } from './appDownloads.health';
import { backfillDownloads, syncDownloads } from './appDownloads.actions';

/**
 * Analytics > App Downloads, and the analytics_* MCP tools generated from it.
 * Only the Analytics console's staff (SUPER_ADMIN, ANALYTICS_MANAGER) may read
 * or sync — checked before any argument is looked at, so a refused caller
 * learns nothing. Sync and backfill are logged with who started them.
 */

const reader = (ctx: GraphQLContext) => requireRole(ctx, ANALYTICS_ROLES);
const platformsOf = (platform?: DownloadPlatform | null): readonly DownloadPlatform[] => (platform ? [platform] : DOWNLOAD_PLATFORMS);

interface RangeArgs {
  from?: string | null;
  to?: string | null;
  platform?: DownloadPlatform | null;
}

type Resolver<A> = (_p: unknown, args: A, ctx: GraphQLContext) => unknown;
const guarded =
  <A>(run: (args: A, ctx: GraphQLContext, userId: string) => unknown): Resolver<A> =>
  (_p, args, ctx) => {
    const user = reader(ctx);
    return run(args, ctx, user.id);
  };

export const appDownloadsResolvers = {
  Query: {
    getAppDownloads: guarded((args: RangeArgs & { page?: number | null; page_size?: number | null }) => {
      const page = paging(args.page, args.page_size);
      return downloadDays(requestedRange(args.from, args.to), platformsOf(args.platform), page);
    }),
    getTodayDownloads: guarded((args: { platform?: DownloadPlatform | null }) => todayDownloads(platformsOf(args.platform))),
    getDownloadSummary: guarded((args: { platform?: DownloadPlatform | null }) => downloadSummary(platformsOf(args.platform))),
    getDownloadTrends: guarded((args: RangeArgs & { granularity?: AnalyticsGranularity | null; compare?: boolean | null }) =>
      downloadTrends(requestedRange(args.from, args.to), args.granularity ?? 'DAY', platformsOf(args.platform), args.compare === true)
    ),
    getPlatformDownloadBreakdown: guarded((args: RangeArgs) =>
      platformBreakdown(requestedRange(args.from, args.to), platformsOf(args.platform))
    ),
    getDownloadConversion: guarded((args: RangeArgs) => downloadConversion(requestedRange(args.from, args.to), platformsOf(args.platform))),
    getAppStoreIntegrationStatus: guarded((_args: unknown, ctx) => integrationStatus(callerEnvironment(ctx.req))),
    getDownloadSyncLogs: guarded(
      (args: { store?: AppInsightStore | null; outcome?: IAppInsightSyncLog['outcome'] | null; page?: number | null; page_size?: number | null }) =>
        downloadSyncLogs({ store: args.store, outcome: args.outcome }, paging(args.page, args.page_size))
    ),
  },
  Mutation: {
    syncAppDownloads: guarded(async (args: { store?: AppInsightStore | null }, ctx, userId) => {
      await syncDownloads(args.store, userId);
      return integrationStatus(callerEnvironment(ctx.req));
    }),
    backfillDownloadHistory: guarded(
      async (args: { store?: AppInsightStore | null; include_observed?: boolean | null }, ctx, userId) => {
        const result = await backfillDownloads(args.store, args.include_observed !== false, userId);
        return { ...result, status: await integrationStatus(callerEnvironment(ctx.req)) };
      }
    ),
  },
};
