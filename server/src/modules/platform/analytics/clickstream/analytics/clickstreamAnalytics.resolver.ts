import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { productFunnel, type FunnelStepInput } from '../../product/product.funnel';
import { productRetention, type CohortBasis } from '../../product/product.retention';
import type { CohortGranularity } from '../../product/product.retention.calc';
import { requireClickstream, type ClickstreamActor } from '../access/clickstreamAccess';
import { recordClickstreamAudit } from '../audit/clickstreamAudit.recorder';
import { isServerFeatureOn } from '../config/clickstreamConfig.flags';
import { behaviourInsights } from '../intelligence/clickstreamInsights';
import { rootCauseAnalysis } from '../intelligence/clickstreamRootCause';
import { behaviourSegments, predictiveSignals, uxQuality } from '../intelligence/clickstreamSignals';
import { signalOf } from '../intelligence/clickstreamSignalRows';
import { globalActivity, liveActivity, queryEvents, userActivity } from './clickstreamActivity';
import { campaignAttribution, comparePeriods, comparePlatforms } from './clickstreamCompare';
import { clickstreamScope, type ClickstreamFilterInput } from './clickstreamFilter';
import { dropoffAnalysis, featureAdoption } from './clickstreamFunnels';
import { trackingHealth } from './clickstreamHealth';
import { globalJourneys, ignoredContent, userInterests, userJourney } from './clickstreamJourney';
import { clickstreamOverview } from './clickstreamOverview';
import { componentPerformance, frustrationAnalysis, screenPerformance } from './clickstreamPerformance';

type Filtered = { filter?: ClickstreamFilterInput | null };

const switchedOff = (label: string) =>
  new GraphQLError(`${label} is switched off in Clickstream configuration.`, { extensions: { code: 'FEATURE_DISABLED' } });

async function requireSwitch(key: string, label: string): Promise<void> {
  if (!(await isServerFeatureOn(key))) throw switchedOff(label);
}

const globalReader = (ctx: GraphQLContext, operation: string) => requireClickstream(ctx, 'clickstream.analytics.global.view', operation);

/**
 * Reading one person's activity: the User Analytics permission, and a
 * data-access audit row saying who looked, at whom, and why.
 */
async function personal(ctx: GraphQLContext, userId: string, operation: string, reason?: string | null): Promise<ClickstreamActor> {
  const actor = await requireClickstream(ctx, 'clickstream.analytics.user.view', operation);
  await recordClickstreamAudit({ category: 'DATA_ACCESS', action: operation, actor, reason: reason ?? '', scope: { user_id: userId } });
  return actor;
}

/** The person a read is about, from its argument or its filter; global reads have none. */
const personOf = (userId: string | null | undefined, filter: ClickstreamFilterInput | null | undefined) => userId || filter?.user_id || null;

async function reader(ctx: GraphQLContext, operation: string, args: Filtered & { user_id?: string | null; reason?: string | null }) {
  const person = personOf(args.user_id, args.filter);
  if (person) await personal(ctx, person, operation, args.reason);
  else await globalReader(ctx, operation);
  return clickstreamScope({ ...(args.filter ?? {}), ...(person ? { user_id: person } : {}) });
}

export const clickstreamAnalyticsResolvers = {
  Query: {
    getClickstreamOverview: async (_p: unknown, args: Filtered, ctx: GraphQLContext) => clickstreamOverview(await reader(ctx, 'getClickstreamOverview', args)),
    queryClickstreamEvents: async (_p: unknown, args: Filtered & { page?: number | null; page_size?: number | null }, ctx: GraphQLContext) =>
      queryEvents(await reader(ctx, 'queryClickstreamEvents', args), args.page, args.page_size),
    getClickstreamLiveActivity: async (_p: unknown, args: Filtered & { minutes?: number | null; limit?: number | null }, ctx: GraphQLContext) => {
      const scope = await reader(ctx, 'getClickstreamLiveActivity', args);
      await requireSwitch('live_activity', 'Live Activity Stream');
      return liveActivity(scope, args.minutes ?? 5, args.limit ?? 100);
    },
    getClickstreamUserActivity: async (_p: unknown, args: Filtered & { user_id: string; limit?: number | null; reason: string }, ctx: GraphQLContext) => {
      if (!args.reason?.trim()) throw new GraphQLError('Say why you are looking at this person’s activity.', { extensions: { code: 'BAD_USER_INPUT' } });
      return userActivity(await reader(ctx, 'getClickstreamUserActivity', args), args.limit ?? 100);
    },
    getClickstreamGlobalActivity: async (_p: unknown, args: Filtered, ctx: GraphQLContext) => globalActivity(await reader(ctx, 'getClickstreamGlobalActivity', args)),
    getClickstreamUserJourney: async (_p: unknown, args: Filtered & { user_id?: string | null; reason?: string | null }, ctx: GraphQLContext) => {
      const scope = await reader(ctx, 'getClickstreamUserJourney', args);
      await requireSwitch('journey', 'User Journey Tracking');
      const [mine, everyone] = await Promise.all([
        scope.input.user_id ? userJourney(scope) : Promise.resolve({ sessions: [] }),
        globalJourneys(scope),
      ]);
      return { ...everyone, sessions: mine.sessions };
    },
    getClickstreamUserInterests: async (_p: unknown, args: Filtered & { user_id?: string | null; reason?: string | null }, ctx: GraphQLContext) =>
      userInterests(await reader(ctx, 'getClickstreamUserInterests', args)),
    getClickstreamIgnoredContent: async (_p: unknown, args: Filtered & { user_id?: string | null; entity_type?: string | null; limit?: number | null; reason?: string | null }, ctx: GraphQLContext) =>
      ignoredContent(await reader(ctx, 'getClickstreamIgnoredContent', args), args.entity_type, args.limit ?? 50),
    getClickstreamComponentPerformance: async (_p: unknown, args: Filtered & { limit?: number | null; sort?: string | null }, ctx: GraphQLContext) => {
      const sort = args.sort === 'RAGE' || args.sort === 'IGNORED' ? args.sort : 'CLICKS';
      return componentPerformance(await reader(ctx, 'getClickstreamComponentPerformance', args), args.limit ?? 50, sort);
    },
    getClickstreamScreenPerformance: async (_p: unknown, args: Filtered & { limit?: number | null }, ctx: GraphQLContext) =>
      screenPerformance(await reader(ctx, 'getClickstreamScreenPerformance', args), args.limit ?? 50),
    getClickstreamFeatureAdoption: async (_p: unknown, args: Filtered, ctx: GraphQLContext) => featureAdoption(await reader(ctx, 'getClickstreamFeatureAdoption', args)),
    getClickstreamConversionFunnel: async (_p: unknown, args: Filtered & { steps: FunnelStepInput[]; window_days?: number | null }, ctx: GraphQLContext) => {
      const scope = await reader(ctx, 'getClickstreamConversionFunnel', args);
      return productFunnel(scope.product, args.steps, args.window_days);
    },
    getClickstreamDropoffAnalysis: async (_p: unknown, args: Filtered & { limit?: number | null }, ctx: GraphQLContext) =>
      dropoffAnalysis(await reader(ctx, 'getClickstreamDropoffAnalysis', args), args.limit ?? 30),
    getClickstreamFrustrationAnalysis: async (_p: unknown, args: Filtered, ctx: GraphQLContext) => frustrationAnalysis(await reader(ctx, 'getClickstreamFrustrationAnalysis', args)),
    getClickstreamRetentionCohorts: async (_p: unknown, args: Filtered & { basis: CohortBasis; granularity?: CohortGranularity | null }, ctx: GraphQLContext) => {
      const scope = await reader(ctx, 'getClickstreamRetentionCohorts', args);
      return productRetention(scope.product, args.basis, args.granularity ?? null);
    },
    getClickstreamCohorts: async (_p: unknown, args: Filtered, ctx: GraphQLContext) => behaviourSegments(await reader(ctx, 'getClickstreamCohorts', args)),
    getClickstreamCampaignAttribution: async (_p: unknown, args: Filtered, ctx: GraphQLContext) => {
      const scope = await reader(ctx, 'getClickstreamCampaignAttribution', args);
      await requireSwitch('campaign_attribution', 'Campaign Attribution');
      return campaignAttribution(scope);
    },
    compareClickstreamPlatforms: async (_p: unknown, args: Filtered, ctx: GraphQLContext) => comparePlatforms(await reader(ctx, 'compareClickstreamPlatforms', args)),
    compareClickstreamPeriods: async (_p: unknown, args: Filtered, ctx: GraphQLContext) => comparePeriods(await reader(ctx, 'compareClickstreamPeriods', args)),
    getClickstreamBehaviourInsights: async (_p: unknown, args: Filtered, ctx: GraphQLContext) => {
      const scope = await reader(ctx, 'getClickstreamBehaviourInsights', args);
      await requireSwitch('behaviour_intelligence', 'Behaviour Intelligence');
      return behaviourInsights(scope);
    },
    getClickstreamRootCauseAnalysis: async (
      _p: unknown,
      args: Filtered & { event_name?: string | null; error_code?: string | null; action_status?: string | null },
      ctx: GraphQLContext
    ) => {
      const scope = await reader(ctx, 'getClickstreamRootCauseAnalysis', args);
      await requireSwitch('behaviour_intelligence', 'Behaviour Intelligence');
      const withAi = await isServerFeatureOn('ai_root_cause');
      return rootCauseAnalysis(scope, args, withAi);
    },
    getClickstreamPredictions: async (_p: unknown, args: Filtered & { limit?: number | null }, ctx: GraphQLContext) => {
      const scope = await reader(ctx, 'getClickstreamPredictions', args);
      await requireSwitch('predictive_analytics', 'Predictive Analytics');
      return predictiveSignals(scope, Math.min(Math.max(args.limit ?? 50, 1), 200));
    },
    getClickstreamUxQuality: async (_p: unknown, args: Filtered, ctx: GraphQLContext) => uxQuality(await reader(ctx, 'getClickstreamUxQuality', args)),
    getClickstreamSignal: async (_p: unknown, args: Filtered & { kind: string }, ctx: GraphQLContext) => {
      const scope = await reader(ctx, 'getClickstreamSignal', args);
      await requireSwitch('behaviour_intelligence', 'Behaviour Intelligence');
      return signalOf(args.kind, scope);
    },
    getClickstreamTrackingHealth: async (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      await globalReader(ctx, 'getClickstreamTrackingHealth');
      return trackingHealth(args.days ?? 7);
    },
  },
};
