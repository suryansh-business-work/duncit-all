import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { logs } from '@observability/log';
import type { TableQueryInput } from '@utils/table-query';
import { ONBOARDING_API_BASE, ONBOARDING_API_CATALOGUE } from './onboardingApi.catalog';
import { channelSettings, saveChannelSettings, type ChannelSettingsInput } from './onboardingChannels';
import { onboardingEngine } from './onboardingEngine';
import { ONBOARDING_EVENTS, ONBOARDING_SCOPES } from './onboardingIntegration.constants';
import { onboardingIntegrationChecks } from './onboardingIntegration.checks';
import { onboardingIntegrationService, type HookInput } from './onboardingIntegration.service';

/**
 * Onboarding staff own every part of this; the Developers portal's managers
 * (Tech and Developers) also run the API side — docs, tests, partner keys,
 * callback hooks and their logs. Which channels carry which applicant message,
 * and an applicant's booking, stay with onboarding staff.
 */
const ONBOARDING_RW = ['SUPER_ADMIN', 'ONBOARDING_MANAGER'];
const INTEGRATION_RW = [...ONBOARDING_RW, 'TECH_MANAGER', 'DEVELOPERS_MANAGER'];

/** Every change is written to the server log with who made it — never a secret or a key. */
const audit = (action: string, by: string, data: Record<string, unknown>) => logs.server.info('onboardingIntegration', action, { by, ...data });

/** MCP runs operations under its own rate-limit client; everything else is a portal test. */
const MCP_APP = 'mcp-tools';
const sourceOf = (ctx: GraphQLContext): 'API' | 'MCP' => (ctx.client?.app === MCP_APP ? 'MCP' : 'API');

function parseParams(raw: string | null | undefined): Record<string, unknown> {
  if (!raw?.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // Falls through to the same refusal as a non-object.
  }
  throw new GraphQLError('params must be a JSON object, e.g. {"kind":"HOST"}', { extensions: { code: 'BAD_USER_INPUT' } });
}

/** The channel layer throws plain errors for bad input; the API answers them as BAD_USER_INPUT. */
async function asInputError<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof GraphQLError) throw error;
    throw new GraphQLError(error instanceof Error ? error.message : String(error), { extensions: { code: 'BAD_USER_INPUT' } });
  }
}

export const onboardingIntegrationResolvers = {
  Query: {
    onboardingApiCatalogue: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return { base_url: ONBOARDING_API_BASE, auth_header: 'x-api-key', scopes: [...ONBOARDING_SCOPES], events: [...ONBOARDING_EVENTS], endpoints: ONBOARDING_API_CATALOGUE };
    },
    onboardingIntegrations: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return onboardingIntegrationService.integrations();
    },
    onboardingCallbackHooks: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return onboardingIntegrationService.hooks();
    },
    onboardingDeliveriesTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return onboardingIntegrationService.deliveriesTable(args.query);
    },
    onboardingIntegrationLogsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return onboardingIntegrationService.logsTable(args.query);
    },
    onboardingIntegrationLog: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return onboardingIntegrationService.log(args.id);
    },
    onboardingChannelSettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ONBOARDING_RW);
      return channelSettings();
    },
    onboardingIntegrationHealth: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return onboardingIntegrationChecks.health();
    },
    validateOnboardingIntegration: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return onboardingIntegrationChecks.validate();
    },
    onboardingApplicantStatus: (_p: unknown, args: { request_no: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ONBOARDING_RW);
      return onboardingEngine.statusByRequestNo(args.request_no);
    },
  },
  Mutation: {
    createOnboardingApiClient: async (_p: unknown, args: { input: { name: string; scopes: string[]; rate_limit_per_minute?: number | null } }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, INTEGRATION_RW);
      const created = await onboardingIntegrationService.createApiClient(args.input, user.id);
      audit('createApiClient', user.id, { key: created.integration.key, scopes: created.integration.scopes });
      return created;
    },
    updateOnboardingIntegration: async (_p: unknown, args: { key: string; input: Parameters<typeof onboardingIntegrationService.updateIntegration>[1] }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, INTEGRATION_RW);
      const row = await onboardingIntegrationService.updateIntegration(args.key, args.input, user.id);
      audit('updateIntegration', user.id, { key: args.key, changes: Object.keys(args.input ?? {}) });
      return row;
    },
    rotateOnboardingApiKey: async (_p: unknown, args: { key: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, INTEGRATION_RW);
      const rotated = await onboardingIntegrationService.rotateKey(args.key, user.id);
      audit('rotateKey', user.id, { key: args.key });
      return rotated;
    },
    revokeOnboardingApiClient: async (_p: unknown, args: { key: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, INTEGRATION_RW);
      const row = await onboardingIntegrationService.revokeApiClient(args.key, user.id);
      audit('revokeApiClient', user.id, { key: args.key });
      return row;
    },
    saveOnboardingCallbackHook: async (_p: unknown, args: { input: HookInput }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, INTEGRATION_RW);
      // A new hook's signing secret is shown once; an AI may never hold it, so MCP only edits existing hooks.
      if (!args.input.id && sourceOf(ctx) === 'MCP') {
        throw new GraphQLError('Create a callback hook in Onboarding › Settings › APIs & Integrations: its signing secret is shown once, to the person who creates it', {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      const saved = await onboardingIntegrationService.saveHook(args.input, user.id);
      audit('saveHook', user.id, { id: saved.hook.id, created: saved.secret != null, events: saved.hook.events });
      return saved;
    },
    deleteOnboardingCallbackHook: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, INTEGRATION_RW);
      const done = await onboardingIntegrationService.deleteHook(args.id);
      audit('deleteHook', user.id, { id: args.id });
      return done;
    },
    testOnboardingCallbackHook: (_p: unknown, args: { id: string; event?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return onboardingIntegrationService.testHook(args.id, args.event);
    },
    retryOnboardingDelivery: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, INTEGRATION_RW);
      const row = await onboardingIntegrationService.retryDelivery(args.id);
      audit('retryDelivery', user.id, { id: args.id, status: row.status });
      return row;
    },
    saveOnboardingChannelSettings: async (_p: unknown, args: { input: ChannelSettingsInput }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ONBOARDING_RW);
      const saved = await asInputError(() => saveChannelSettings(args.input, user.id));
      audit('saveChannelSettings', user.id, { openwa_events: saved.events.filter((row) => row.openwa).map((row) => row.event) });
      return saved;
    },
    testOnboardingApi: (_p: unknown, args: { endpoint_id: string; params?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return onboardingIntegrationChecks.testApi(args.endpoint_id, parseParams(args.params), sourceOf(ctx));
    },
    runOnboardingSafeTests: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, INTEGRATION_RW);
      return onboardingIntegrationChecks.runSafeTests(sourceOf(ctx));
    },
  },
};
