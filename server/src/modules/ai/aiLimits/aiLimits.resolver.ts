import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { AI_USAGE_READ, AI_USAGE_WRITE } from '@modules/ai/openaiUsage/openaiUsage.resolver';
import { aiSwitchedOff } from './aiLimits.guard';
import { myAiUsage } from './aiLimits.mine';
import { usageReport, type ReportInput } from './aiLimits.report';
import { aiLimitRequests, type DecisionInput, type RequestInput } from './aiLimits.requests';
import { searchPeople } from './aiLimits.rows';
import { aiLimitsService, settingsPub, type SetLimitInput } from './aiLimits.service';
import { saveAiLimitSettings, type AiLimitSettingsInput } from './aiLimits.settings';
import { subscriptionReport } from './aiLimits.subscription';

/**
 * The people who read AI spend decide who may spend it. Everybody signed in
 * reads their own usage and may ask for more — the id always comes from the
 * session, never from an argument.
 */

interface TargetArgs {
  scope: string;
  key: string;
}

export const aiLimitsResolvers = {
  Query: {
    aiLimitsOverview: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, AI_USAGE_READ);
      return aiLimitsService.overview();
    },
    aiLimitSettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, AI_USAGE_READ);
      return aiLimitsService.settings();
    },
    aiLimitPlaces: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, AI_USAGE_READ);
      return aiLimitsService.places();
    },
    aiLimitPeopleTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, AI_USAGE_READ);
      return aiLimitsService.peopleTable(args.query);
    },
    aiLimitAllowance: (_p: unknown, args: TargetArgs, ctx: GraphQLContext) => {
      requireRole(ctx, AI_USAGE_READ);
      return aiLimitsService.one(args.scope, args.key);
    },
    aiLimitFindPeople: (_p: unknown, args: { search: string }, ctx: GraphQLContext) => {
      requireRole(ctx, AI_USAGE_READ);
      return searchPeople(args.search);
    },
    aiUsageReport: (_p: unknown, args: ReportInput, ctx: GraphQLContext) => {
      requireRole(ctx, AI_USAGE_READ);
      return usageReport(args);
    },
    aiSubscriptionReport: (_p: unknown, args: { range_days?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, AI_USAGE_READ);
      return subscriptionReport(args.range_days);
    },
    aiLimitRequestsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, AI_USAGE_READ);
      return aiLimitRequests.table(args.query);
    },
    myAiUsage: (_p: unknown, args: { range_days?: number | null }, ctx: GraphQLContext) => myAiUsage(requireAuth(ctx), args.range_days),
    myAiSwitchedOff: (_p: unknown, _a: unknown, ctx: GraphQLContext) => aiSwitchedOff(requireAuth(ctx).id),
  },
  Mutation: {
    updateAiLimitSettings: async (_p: unknown, args: { input: AiLimitSettingsInput }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, AI_USAGE_WRITE);
      return settingsPub(await saveAiLimitSettings(args.input, actor.id));
    },
    setAiLimit: (_p: unknown, args: { input: SetLimitInput }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, AI_USAGE_WRITE);
      return aiLimitsService.setLimit(args.input, actor);
    },
    addAiLimitExtra: (_p: unknown, args: TargetArgs & { amount_usd: number; note?: string | null }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, AI_USAGE_WRITE);
      return aiLimitsService.addExtra(args, actor);
    },
    setAiLimitBlocked: (_p: unknown, args: TargetArgs & { blocked: boolean; note?: string | null }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, AI_USAGE_WRITE);
      return aiLimitsService.setBlocked(args, actor);
    },
    resetAiLimit: (_p: unknown, args: TargetArgs, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, AI_USAGE_WRITE);
      return aiLimitsService.reset(args.scope, args.key, actor);
    },
    decideAiLimitRequest: (_p: unknown, args: { id: string; input: DecisionInput }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, AI_USAGE_WRITE);
      return aiLimitRequests.decide(args.id, args.input, actor);
    },
    requestMoreAiUsage: (_p: unknown, args: { input: RequestInput }, ctx: GraphQLContext) => aiLimitRequests.create(args.input, requireAuth(ctx)),
  },
};
