import { waCampaignService } from './waCampaign.service';
import { waLogService } from './waLog.service';
import type { WaCampaignAudience } from './waCampaign.model';
import type { ManualContact } from './waCampaign.recipients';
import { audienceListService } from './audienceList.service';
import { WHATSAPP_CAMPAIGN_ROLES } from './campaigns/campaign.access';
import { CRM_AUDIENCE_SEND_ROLES, readsContacts } from './crmAudience/crmAudience.access';
import type { GraphQLContext } from '@context';
import { LOGS_READER, requireRole } from '@middleware/rbac';
import { actorOf } from '@modules/platform/whatsapp/delivery/delivery.actor';

// WhatsApp sends are run from the Communications console.
const ADMIN_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'COMMUNICATIONS_MANAGER'];
// What the send log and the detail a row opens read — the rows, one send, its
// recipients, the rate card's currency and the AiSensy template the message was
// drawn from — are read from the Logs console too. Sending never is.
const LOG_READ = [...ADMIN_ROLES, LOGS_READER];
// A campaign is written in the Marketing console too: what AiSensy has to send, and trying it out.
const CATALOGUE_READ = [...WHATSAPP_CAMPAIGN_ROLES, LOGS_READER];

/** A send to CRM leads, or the count of one, needs a seat that works with them. */
async function requireSendAccess(ctx: GraphQLContext, listId?: string | null) {
  const user = requireRole(ctx, ADMIN_ROLES);
  if (listId && (await audienceListService.kindOf(listId)) === 'CRM') requireRole(ctx, CRM_AUDIENCE_SEND_ROLES);
  return user;
}

// What happened to CRM leads is read by whoever may write to them, and from the logs.
const LEAD_LOG_READ = [...CRM_AUDIENCE_SEND_ROLES, LOGS_READER];

/** A campaign that went to CRM leads is worked with by a seat that works with them. */
async function requireCampaignAccess(ctx: GraphQLContext, campaignId: string, roles: string[], leadRoles: string[]) {
  const user = requireRole(ctx, roles);
  if (await waCampaignService.wentToLeads(campaignId)) requireRole(ctx, leadRoles);
  return user;
}

export const waCampaignResolvers = {
  Query: {
    waCampaignConfigured: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, WHATSAPP_CAMPAIGN_ROLES);
      return waCampaignService.configured();
    },
    waCampaignNames: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return waCampaignService.names();
    },
    waCampaignVariables: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, WHATSAPP_CAMPAIGN_ROLES);
      return waCampaignService.variables();
    },
    waCampaignReach: async (
      _p: unknown,
      args: {
        audience: WaCampaignAudience;
        audience_list_id?: string | null;
        user_ids?: string[] | null;
        contacts?: ManualContact[] | null;
      },
      ctx: GraphQLContext
    ) => {
      await requireSendAccess(ctx, args.audience_list_id);
      return waCampaignService.reach(args.audience, {
        audience_list_id: args.audience_list_id,
        user_ids: args.user_ids ?? [],
        contacts: args.contacts ?? [],
      });
    },
    waCampaignUserSearch: (_p: unknown, args: { search: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return waCampaignService.userSearch(args.search);
    },
    waPricing: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return waCampaignService.pricing();
    },
    waCampaignDashboard: (
      _p: unknown,
      args: { from?: string | null; to?: string | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return waCampaignService.dashboard({ from: args.from, to: args.to });
    },
    waCampaignsTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return waCampaignService.table(args.query);
    },
    waLogs: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return waLogService.table(args.query);
    },
    waSendCounts: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return waLogService.counts();
    },
    waCampaign: (_p: unknown, args: { campaign_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return waCampaignService.byId(args.campaign_id);
    },
    waCampaignRecipients: async (
      _p: unknown,
      args: { campaign_id: string; query?: any },
      ctx: GraphQLContext
    ) => {
      await requireCampaignAccess(ctx, args.campaign_id, LOG_READ, LEAD_LOG_READ);
      return waCampaignService.recipients(args.campaign_id, args.query, readsContacts(ctx));
    },
    waCampaignRecipientsCsv: async (_p: unknown, args: { campaign_id: string }, ctx: GraphQLContext) => {
      await requireCampaignAccess(ctx, args.campaign_id, LOG_READ, LEAD_LOG_READ);
      return waCampaignService.recipientsCsv(args.campaign_id, readsContacts(ctx));
    },
    aisensyProjectConfigured: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, CATALOGUE_READ);
      return waCampaignService.projectConfigured();
    },
    aisensyCampaigns: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, CATALOGUE_READ);
      return waCampaignService.aisensyCampaigns();
    },
    aisensyTemplates: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, CATALOGUE_READ);
      return waCampaignService.aisensyTemplates();
    },
  },

  Mutation: {
    createWaCampaignName: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return waCampaignService.createName(args.input, user.id);
    },
    deleteWaCampaignName: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return waCampaignService.removeName(args.id);
    },
    sendWaCampaign: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = await requireSendAccess(ctx, args.input?.audience_list_id);
      return waCampaignService.send(args.input, user.id);
    },
    cancelWaCampaign: (_p: unknown, args: { campaign_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return waCampaignService.cancel(args.campaign_id);
    },
    retryWaCampaign: async (_p: unknown, args: { campaign_id: string }, ctx: GraphQLContext) => {
      await requireCampaignAccess(ctx, args.campaign_id, ADMIN_ROLES, CRM_AUDIENCE_SEND_ROLES);
      return waCampaignService.retry(args.campaign_id);
    },
    sendWaTestMessage: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_ROLES);
      return waCampaignService.testSend(args.input, await actorOf(user));
    },
    deleteWaCampaign: (_p: unknown, args: { campaign_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return waCampaignService.remove(args.campaign_id);
    },
    updateWaPricing: (_p: unknown, args: { input: Record<string, unknown> }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return waCampaignService.updatePricing(args.input);
    },
  },
};
