import type { GraphQLContext } from '@context';
import { LOGS_READER, hasRole, requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { marketingService } from './marketing.service';
import { marketingDashboardService } from './marketingDashboard.service';
import { audienceService } from './audience.service';
import { audienceListService } from './audienceList.service';
import { CRM_AUDIENCE_SEND_ROLES, readsContacts, requireCrmAudience } from './crmAudience/crmAudience.access';
import type { AudienceKind } from './crmAudience/crmAudience.types';

const ADMIN_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];
/** The dashboard is the one page an editor opens on too. */
const DASHBOARD_ROLES = [...ADMIN_ROLES, 'MARKETING_EDITOR'];
// A WhatsApp send in the Communications console picks one of these lists, and
// the WhatsApp log (there and in the Logs console) names the one a send used.
const AUDIENCE_READ = [...ADMIN_ROLES, 'COMMUNICATIONS_MANAGER', LOGS_READER];
// Who is offered CRM lists in a dropdown: the seats that send to them, and the log that names the one a send used.
const CRM_LIST_READ = [...CRM_AUDIENCE_SEND_ROLES, LOGS_READER];
// Whoever may hold a list of either kind; which kind decides the rest.
const LIST_ROLES = [...ADMIN_ROLES, 'CRM_MANAGER'];

/** A CRM list is refused to a seat with no CRM audience, whichever call it came through. */
async function requireListAccess(ctx: GraphQLContext, id: string) {
  requireRole(ctx, LIST_ROLES);
  const kind = await audienceListService.kindOf(id);
  return kind === 'CRM' ? requireCrmAudience(ctx) : requireRole(ctx, ADMIN_ROLES);
}

/** Sending to CRM leads needs the seat that may build an audience of them. */
async function requireSendAccess(ctx: GraphQLContext, listId?: string | null) {
  const user = requireRole(ctx, ADMIN_ROLES);
  if (listId && (await audienceListService.kindOf(listId)) === 'CRM') requireCrmAudience(ctx);
  return user;
}

export const marketingResolvers = {
  MarketingDashboard: {
    // A field of its own, resolved only when a client asks for it: "mine" is
    // the signed-in person's, and older consoles that never ask pay nothing.
    // The Inbox's own gate (INBOX_ROLES) is the same four roles as the dashboard's.
    inbox: (_board: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, DASHBOARD_ROLES);
      return marketingDashboardService.inbox(user.id);
    },
  },
  Query: {
    marketingDashboard: (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, DASHBOARD_ROLES);
      return marketingDashboardService.overview(args.days ?? 30);
    },
    audienceTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceService.table(args.query);
    },
    audienceFilterOptions: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceService.filterOptions();
    },
    audienceListsTable: (
      _p: unknown,
      args: { query?: TableQueryInput | null; kind?: AudienceKind | null },
      ctx: GraphQLContext
    ) => {
      const kind = args.kind ?? 'IN_APP';
      if (kind === 'CRM') requireCrmAudience(ctx);
      else requireRole(ctx, ADMIN_ROLES);
      return audienceListService.table(args.query, kind);
    },
    audienceListMembersTable: (
      _p: unknown,
      args: { list_id: string; query?: any },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceListService.membersTable(args.list_id, args.query);
    },
    audienceListCandidatesTable: (
      _p: unknown,
      args: { list_id: string; query?: any },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceListService.candidatesTable(args.list_id, args.query);
    },
    audienceList: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      await requireListAccess(ctx, args.id);
      return audienceListService.get(args.id);
    },
    audienceListOwners: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, LIST_ROLES);
      return audienceListService.ownerOptions();
    },
    audienceLists: (_p: unknown, args: { kinds?: AudienceKind[] | null }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, AUDIENCE_READ);
      const kinds = args.kinds ?? ['IN_APP'];
      // Whoever may not send to CRM leads is not offered the lists of them.
      const seesCrm = hasRole(user, CRM_LIST_READ);
      return audienceListService.list(seesCrm ? kinds : kinds.filter((kind) => kind !== 'CRM'));
    },
    marketingCampaigns: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return marketingService.list();
    },
    marketingCampaign: (_p: unknown, args: { campaign_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return marketingService.byId(args.campaign_id);
    },
    marketingCampaignVariables: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return marketingService.variables();
    },
    marketingCampaignsTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return marketingService.table(args.query);
    },
    marketingCampaignPreviewCards: (
      _p: unknown,
      args: { type: 'POD' | 'CLUB' },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return marketingService.previewCards(args.type);
    },
    marketingCampaignRecipientsTable: (
      _p: unknown,
      args: { campaign_id: string; query?: TableQueryInput | null },
      ctx: GraphQLContext
    ) => {
      requireCrmAudience(ctx);
      return marketingService.recipientsTable(args.campaign_id, readsContacts(ctx), args.query);
    },
    renderMarketingCampaign: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return marketingService.renderPreview(args.input);
    },
  },
  Mutation: {
    createAudienceList: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceListService.create(args.input, ctx.user?.id ?? null);
    },
    duplicateAudienceListAsFixed: async (
      _p: unknown,
      args: { id: string; name: string },
      ctx: GraphQLContext
    ) => {
      const user = await requireListAccess(ctx, args.id);
      return audienceListService.duplicateAsFixed(args.id, args.name, user.id);
    },
    addAudienceListMembers: (
      _p: unknown,
      args: { id: string; user_ids: string[] },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceListService.addMembers(args.id, args.user_ids);
    },
    removeAudienceListMember: (
      _p: unknown,
      args: { id: string; user_id: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceListService.removeMember(args.id, args.user_id);
    },
    deleteAudienceList: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      await requireListAccess(ctx, args.id);
      return audienceListService.remove(args.id);
    },
    deleteMarketingCampaign: (_p: unknown, args: { campaign_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return marketingService.remove(args.campaign_id);
    },
    createMarketingCampaign: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      await requireSendAccess(ctx, args.input?.audience_list_id);
      return marketingService.create(args.input, ctx.user?.id ?? null);
    },
    sendMarketingCampaign: async (_p: unknown, args: { campaign_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      await requireSendAccess(ctx, await marketingService.audienceListId(args.campaign_id));
      return marketingService.send(args.campaign_id);
    },
  },
};