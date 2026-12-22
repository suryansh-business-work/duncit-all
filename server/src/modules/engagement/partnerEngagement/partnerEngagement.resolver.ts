import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { PORTAL_ROLE_REQUIREMENTS } from '@modules/portals/portal.constants';
import { engagementDashboard, engagementPartnersTable } from './partnerEngagement.table';
import {
  engagementPartner,
  engagementPartnerActivity,
  engagementPartnerCalls,
  engagementPartnerIssues,
  engagementPartnerPods,
} from './partnerEngagement.detail';
import {
  createEngagementAudience,
  logEngagementCall,
  startEngagementCall,
  type EngagementAudienceInput,
  type LogEngagementCallInput,
} from './partnerEngagement.actions';
import { refreshEngagementPartners } from './partnerEngagement.refresh';
import { engagementSettingsService, type EngagementSettingsInput } from './partnerEngagement.settings';

/**
 * Every Engagement field is the Engagement console's: its seats (read from the
 * portal map, so "who may sign in" and "who may read this" cannot disagree)
 * plus SUPER_ADMIN. Partners' phone numbers, logs and calls are never served
 * to anybody else through here.
 */
export const ENGAGEMENT_ROLES = ['SUPER_ADMIN', ...PORTAL_ROLE_REQUIREMENTS.engagement];

type IdArgs = { id: string };

/** A refresh asked for while one runs joins it, so a double click cannot start two. */
let running: Promise<number> | null = null;
export function refreshOnce(): Promise<number> {
  running ??= refreshEngagementPartners().finally(() => {
    running = null;
  });
  return running;
}

export const partnerEngagementResolvers = {
  Query: {
    engagementPartnersTable: (_p: unknown, args: { query?: TableQueryInput | null; inactive_only?: boolean | null }, ctx: GraphQLContext) => {
      requireRole(ctx, ENGAGEMENT_ROLES);
      return engagementPartnersTable(args);
    },
    engagementDashboard: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ENGAGEMENT_ROLES);
      return engagementDashboard();
    },
    engagementPartner: (_p: unknown, args: IdArgs, ctx: GraphQLContext) => {
      requireRole(ctx, ENGAGEMENT_ROLES);
      return engagementPartner(args.id);
    },
    engagementPartnerPods: (_p: unknown, args: IdArgs, ctx: GraphQLContext) => {
      requireRole(ctx, ENGAGEMENT_ROLES);
      return engagementPartnerPods(args.id);
    },
    engagementPartnerActivity: (_p: unknown, args: IdArgs, ctx: GraphQLContext) => {
      requireRole(ctx, ENGAGEMENT_ROLES);
      return engagementPartnerActivity(args.id);
    },
    engagementPartnerIssues: (_p: unknown, args: IdArgs, ctx: GraphQLContext) => {
      requireRole(ctx, ENGAGEMENT_ROLES);
      return engagementPartnerIssues(args.id);
    },
    engagementPartnerCalls: (_p: unknown, args: IdArgs, ctx: GraphQLContext) => {
      requireRole(ctx, ENGAGEMENT_ROLES);
      return engagementPartnerCalls(args.id);
    },
    engagementSettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ENGAGEMENT_ROLES);
      return engagementSettingsService.pub();
    },
  },
  Mutation: {
    logEngagementCall: (_p: unknown, args: { input: LogEngagementCallInput }, ctx: GraphQLContext) =>
      logEngagementCall(args.input, requireRole(ctx, ENGAGEMENT_ROLES).id),
    startEngagementCall: (_p: unknown, args: { partner_id: string; notes?: string | null }, ctx: GraphQLContext) =>
      startEngagementCall(args.partner_id, args.notes, requireRole(ctx, ENGAGEMENT_ROLES).id),
    createEngagementAudience: (_p: unknown, args: { input: EngagementAudienceInput }, ctx: GraphQLContext) =>
      createEngagementAudience(args.input, requireRole(ctx, ENGAGEMENT_ROLES).id),
    refreshEngagementPartners: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ENGAGEMENT_ROLES);
      return refreshOnce();
    },
    updateEngagementSettings: (_p: unknown, args: { input: EngagementSettingsInput }, ctx: GraphQLContext) =>
      engagementSettingsService.update(args.input ?? {}, requireRole(ctx, ENGAGEMENT_ROLES).id),
  },
};
