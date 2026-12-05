import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { LOGS_READER, requireRole } from '@middleware/rbac';
import { WHATSAPP_CAMPAIGN_ROLES } from '@modules/crm/marketing/campaigns/campaign.access';
import { AISENSY_LOG_READERS } from '@modules/platform/aisensy/aisensy.logs.resolver';
import { logs } from '@observability/log';
import type { TableQueryInput } from '@utils/table-query';
import { actorOf } from './delivery.actor';
import { AISENSY_CAPABILITIES, campaignAnalytics, campaignDetail } from './delivery.campaigns';
import { catalogue, templatesNamed } from './delivery.catalogue';
import { deliveryByMessageId, deliveryDetail } from './delivery.detail';
import { webhookHealth } from './delivery.health';
import { testPreflight, type PreflightInput } from './delivery.preflight';
import { reconcileDue, reconcileMessage } from './delivery.reconcile';
import { retryMessage } from './delivery.retry';
import { deliveryStats } from './delivery.stats';
import { DELIVERY_ROW_KINDS, deliveryTable, type DeliveryRowKind } from './delivery.table';
import { replayWebhook } from './delivery.webhook';

/**
 * Who may do what. The log is platform-wide, so it is read by whoever reads
 * the AiSensy logs (no city admins). Asking AiSensy again and replaying a
 * webhook change only what we know, never what was sent. Sending a failed
 * message again is a paid send: the same people who run WhatsApp sends.
 */
const READERS = AISENSY_LOG_READERS;
const CATALOGUE_READ = [...WHATSAPP_CAMPAIGN_ROLES, LOGS_READER];
const TEST_SENDERS = ['SUPER_ADMIN', 'CITY_ADMIN', 'COMMUNICATIONS_MANAGER'];
const TRACKERS = ['SUPER_ADMIN', 'TECH_MANAGER', 'COMMUNICATIONS_MANAGER'];
const RESENDERS = ['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER'];

const badKind = () =>
  new GraphQLError(`kind must be one of ${DELIVERY_ROW_KINDS.join(', ')}`, {
    extensions: { code: 'BAD_USER_INPUT' },
  });

function kindOf(value: string): DeliveryRowKind {
  const kind = DELIVERY_ROW_KINDS.find((entry) => entry === value);
  if (!kind) throw badKind();
  return kind;
}

async function templateList(fresh: boolean) {
  const cat = await catalogue(fresh);
  return {
    templates: cat.templates,
    truncated: cat.truncated,
    fetched_at: cat.fetched_at?.toISOString() ?? '',
    error: cat.error,
  };
}

export const whatsappDeliveryResolvers = {
  Query: {
    whatsappDeliveryLog: (_p: unknown, args: { input?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, READERS);
      return deliveryTable(args.input);
    },
    whatsappDeliveryMessage: (_p: unknown, args: { kind: string; id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, READERS);
      return deliveryDetail(kindOf(args.kind), args.id);
    },
    whatsappDeliveryByMessageId: (_p: unknown, args: { message_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, READERS);
      return deliveryByMessageId(args.message_id);
    },
    whatsappDeliveryStats: (
      _p: unknown,
      args: {
        from?: string | null;
        to?: string | null;
        provider?: string | null;
      },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, READERS);
      return deliveryStats(args);
    },
    whatsappWebhookHealth: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, READERS);
      return webhookHealth();
    },
    whatsappTestPreflight: (_p: unknown, args: { input: PreflightInput }, ctx: GraphQLContext) => {
      requireRole(ctx, TEST_SENDERS);
      return testPreflight(args.input);
    },
    aisensyTemplateList: (_p: unknown, args: { fresh?: boolean | null }, ctx: GraphQLContext) => {
      requireRole(ctx, CATALOGUE_READ);
      return templateList(Boolean(args.fresh));
    },
    aisensyTemplatesByName: async (_p: unknown, args: { name: string; language?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, CATALOGUE_READ);
      return templatesNamed(await catalogue(), args.name, args.language);
    },
    aisensyTemplateById: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, CATALOGUE_READ);
      return (await catalogue()).templates.find((template) => template.id === args.id.trim()) ?? null;
    },
    aisensyCampaignDetail: (_p: unknown, args: { name: string }, ctx: GraphQLContext) => {
      requireRole(ctx, CATALOGUE_READ);
      return campaignDetail(args.name);
    },
    aisensyCampaignAnalytics: (_p: unknown, args: { name: string; from?: string | null; to?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, READERS);
      return campaignAnalytics(args.name, args.from, args.to);
    },
    aisensyCapabilities: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, CATALOGUE_READ);
      return AISENSY_CAPABILITIES;
    },
  },
  Mutation: {
    refreshWhatsappDeliveryStatus: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, TRACKERS);
      const outcome = await reconcileMessage(args.id);
      return { ...outcome, message: await deliveryDetail('MESSAGE', args.id) };
    },
    reconcileWhatsappDelivery: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, TRACKERS);
      return reconcileDue();
    },
    replayAisensyWebhook: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, TRACKERS);
      const row = await replayWebhook(args.id);
      logs.server.info('whatsapp', 'webhookReplay', {
        webhook_id: args.id,
        actor_id: user.id,
        status: row.processing_status,
      });
      return { ...row, id: String(row._id), at: row.at.toISOString() };
    },
    retryWhatsappMessage: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, RESENDERS);
      const result = await retryMessage(args.id, await actorOf(user));
      logs.server.info('whatsapp', 'manualRetry', {
        log_id: args.id,
        new_log_id: result.log_id,
        actor_id: user.id,
        status: result.delivery_status,
      });
      return result;
    },
  },
};
