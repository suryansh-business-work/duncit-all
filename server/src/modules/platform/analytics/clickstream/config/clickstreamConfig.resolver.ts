import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import { requireClickstream } from '../access/clickstreamAccess';
import { EVENT_REGISTRY, dataClassOf } from '../clickstream.registry';
import { clientSliceOf, effectiveFromState, isClickstreamPlatform, segmentsOf } from './clickstreamConfig.effective';
import { clickstreamConfigHistory } from './clickstreamConfig.history';
import { presentConfig, presentEffective, presentRule, presentSwitches } from './clickstreamConfig.present';
import { clickstreamConfigService } from './clickstreamConfig.service';
import { environmentDefaults, getConfigState } from './clickstreamConfig.store';

type Pair = { key: string; enabled: boolean };
const toRecord = (pairs: readonly Pair[] | null | undefined) =>
  pairs ? Object.fromEntries(pairs.map((pair) => [pair.key, pair.enabled])) : undefined;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** GraphQL leaves an omitted field undefined and a cleared one null; the validators want neither for an unset value. */
function definedOnly<T extends Record<string, unknown>>(value: T | null | undefined): Partial<T> | undefined {
  if (!value) return undefined;
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== null && item !== undefined)) as Partial<T>;
}

interface SettingsArgs {
  input: {
    switches?: Pair[] | null;
    limits?: Record<string, unknown> | null;
    recording?: Record<string, unknown> | null;
    quotas?: Record<string, unknown> | null;
    retention?: { data_type: string; days: number }[] | null;
    expected_version?: number | null;
    reason: string;
  };
}

function settingsPatch({ input }: SettingsArgs) {
  return {
    features: toRecord(input.switches),
    limits: definedOnly(input.limits),
    recording: definedOnly(input.recording),
    quotas: definedOnly(input.quotas),
    retention: input.retention ? Object.fromEntries(input.retention.map((row) => [row.data_type, row.days])) : undefined,
    expected_version: input.expected_version ?? undefined,
    reason: input.reason,
  };
}

interface RuleArgs {
  input: {
    id?: string | null;
    scope: string;
    match: string;
    platform?: string | null;
    switches: Pair[];
    sample_rate?: number | null;
    enabled?: boolean | null;
    starts_at?: string | null;
    expires_at?: string | null;
    reason: string;
  };
}

const rulePayload = ({ input }: RuleArgs) => ({
  ...(input.id ? { id: input.id } : {}),
  scope: input.scope,
  match: input.match,
  platform: input.platform ?? '',
  features: toRecord(input.switches) ?? {},
  sample_rate: input.sample_rate ?? null,
  enabled: input.enabled ?? true,
  starts_at: input.starts_at ?? null,
  expires_at: input.expires_at ?? null,
  reason: input.reason,
});

async function rolesOf(userId: string | null | undefined): Promise<string[] | null> {
  if (!userId) return null;
  const user = await UserModel.findById(userId).select('roles').lean();
  if (!user) throw badInput('That person does not exist.');
  return (user as { roles?: string[] }).roles ?? [];
}

const manage = (ctx: GraphQLContext, operation: string) => requireClickstream(ctx, 'clickstream.config.manage', operation);

export const clickstreamConfigResolvers = {
  Query: {
    // Public on purpose: a visitor's app needs to know what it may collect before anyone signs in.
    clickstreamClientConfig: async (_p: unknown, args: { platform: string; app_version?: string | null }, ctx: GraphQLContext) => {
      if (!isClickstreamPlatform(args.platform)) throw badInput('Unknown platform.');
      const state = await getConfigState();
      const effective = effectiveFromState(state, {
        platform: args.platform,
        app_version: args.app_version ?? '',
        user_id: ctx.user?.id ?? null,
        segments: segmentsOf(ctx.user ?? null),
      });
      return clientSliceOf(effective);
    },
    getClickstreamConfig: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.analytics.global.view', 'getClickstreamConfig');
      return presentConfig(await getConfigState());
    },
    getClickstreamEffectiveConfig: async (
      _p: unknown,
      args: { platform: string; app_version?: string | null; user_id?: string | null; segment?: string | null },
      ctx: GraphQLContext
    ) => {
      await requireClickstream(ctx, 'clickstream.analytics.global.view', 'getClickstreamEffectiveConfig');
      if (!isClickstreamPlatform(args.platform)) throw badInput('Unknown platform.');
      const roles = await rolesOf(args.user_id);
      const segments = roles ? segmentsOf({ roles }) : segmentsOf(null);
      const effective = effectiveFromState(await getConfigState(), {
        platform: args.platform,
        app_version: args.app_version ?? '',
        user_id: args.user_id ?? null,
        segments: args.segment ? [...new Set([...segments, args.segment])] : segments,
      });
      return presentEffective(effective);
    },
    listClickstreamFeatures: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.analytics.global.view', 'listClickstreamFeatures');
      const state = await getConfigState();
      const defaults = environmentDefaults();
      const values = Object.fromEntries(Object.keys(defaults).map((key) => [key, state.features[key] ?? defaults[key]]));
      const sources = Object.fromEntries(Object.keys(defaults).map((key) => [key, key in state.features ? 'global' : 'default']));
      return presentSwitches(values, sources);
    },
    getClickstreamEventRegistry: async (_p: unknown, args: { category?: string | null }, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.analytics.global.view', 'getClickstreamEventRegistry');
      return EVENT_REGISTRY.filter((entry) => !args.category || entry.category === args.category).map((entry) => ({
        name: entry.name,
        category: entry.category,
        feature: entry.feature,
        priority: entry.priority,
        data_class: dataClassOf(entry.name),
        description: entry.description,
      }));
    },
    listClickstreamConfigVersions: async (_p: unknown, args: { limit?: number | null }, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.audit.view', 'listClickstreamConfigVersions');
      return clickstreamConfigHistory.versions(args.limit ?? 50);
    },
    exportClickstreamConfig: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'exportClickstreamConfig');
      return clickstreamConfigHistory.exportJson(actor);
    },
  },
  Mutation: {
    updateClickstreamConfig: async (_p: unknown, args: SettingsArgs, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'updateClickstreamConfig');
      return presentConfig(await clickstreamConfigService.updateSettings(settingsPatch(args), actor));
    },
    toggleClickstreamFeature: async (_p: unknown, args: { input: { key: string; enabled: boolean; expires_at?: string | null; reason: string } }, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'toggleClickstreamFeature');
      return presentConfig(await clickstreamConfigService.toggleFeature({ ...args.input, expires_at: args.input.expires_at ?? null }, actor));
    },
    manageClickstreamSampling: async (_p: unknown, args: { input: Parameters<typeof clickstreamConfigService.manageSampling>[0] }, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'manageClickstreamSampling');
      return presentConfig(await clickstreamConfigService.manageSampling(args.input, actor));
    },
    manageClickstreamExclusions: async (_p: unknown, args: { input: Parameters<typeof clickstreamConfigService.manageExclusions>[0] }, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'manageClickstreamExclusions');
      return presentConfig(await clickstreamConfigService.manageExclusions(args.input, actor));
    },
    saveClickstreamRule: async (_p: unknown, args: RuleArgs, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'saveClickstreamRule');
      return presentRule(await clickstreamConfigService.saveRule(rulePayload(args), actor));
    },
    deleteClickstreamRule: async (_p: unknown, args: { id: string; reason: string }, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'deleteClickstreamRule');
      return clickstreamConfigService.deleteRule(args.id, { reason: args.reason }, actor);
    },
    emergencyDisableClickstream: async (_p: unknown, args: { reason: string }, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'emergencyDisableClickstream');
      return presentConfig(await clickstreamConfigService.emergencyDisable({ reason: args.reason }, actor));
    },
    clearClickstreamEmergency: async (_p: unknown, args: { reason: string }, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'clearClickstreamEmergency');
      return presentConfig(await clickstreamConfigService.clearEmergency({ reason: args.reason }, actor));
    },
    resetClickstreamConfig: async (_p: unknown, args: { reason: string }, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'resetClickstreamConfig');
      return presentConfig(await clickstreamConfigService.resetDefaults({ reason: args.reason }, actor));
    },
    importClickstreamConfig: async (_p: unknown, args: { input: { config_json: string; reason: string } }, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'importClickstreamConfig');
      return presentConfig(await clickstreamConfigHistory.importJson(args.input, actor));
    },
    rollbackClickstreamConfig: async (_p: unknown, args: { version: number; reason: string }, ctx: GraphQLContext) => {
      const actor = await manage(ctx, 'rollbackClickstreamConfig');
      return presentConfig(await clickstreamConfigHistory.rollback(args.version, { reason: args.reason }, actor));
    },
  },
};
