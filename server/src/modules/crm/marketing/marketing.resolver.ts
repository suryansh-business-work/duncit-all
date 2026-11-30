import type { GraphQLContext } from '@context';
import { LOGS_READER, requireRole } from '@middleware/rbac';
import { marketingService } from './marketing.service';
import { marketingDashboardService } from './marketingDashboard.service';
import { audienceService } from './audience.service';
import { audienceListService } from './audienceList.service';

const ADMIN_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];
/** The dashboard is the one page an editor opens on too. */
const DASHBOARD_ROLES = [...ADMIN_ROLES, 'MARKETING_EDITOR'];
// A WhatsApp send in the Communications console picks one of these lists, and
// the WhatsApp log (there and in the Logs console) names the one a send used.
const AUDIENCE_READ = [...ADMIN_ROLES, 'COMMUNICATIONS_MANAGER', LOGS_READER];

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
    audienceListsTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceListService.table(args.query);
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
    audienceList: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceListService.get(args.id);
    },
    audienceListOwners: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceListService.ownerOptions();
    },
    audienceLists: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, AUDIENCE_READ);
      return audienceListService.list();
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
    deleteAudienceList: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return audienceListService.remove(args.id);
    },
    deleteMarketingCampaign: (_p: unknown, args: { campaign_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return marketingService.remove(args.campaign_id);
    },
    createMarketingCampaign: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return marketingService.create(args.input, ctx.user?.id ?? null);
    },
    sendMarketingCampaign: (_p: unknown, args: { campaign_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return marketingService.send(args.campaign_id);
    },
  },
};