import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { CRM_RW, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { leadFunnelAi } from './leadFunnel.ai';
import { leadFunnelService, type FunnelInput } from './leadFunnel.service';
import { saveLeadStages, type SaveStagesInput } from './leadStage.save';
import { leadStageService } from './leadStage.service';
import { leadStatusService } from './leadStage.status';

const RW = [...CRM_RW];

export const leadStageResolvers = {
  Query: {
    crmLeadStages: async (_p: unknown, args: { entity_type: CrmLeadEntityType }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      const [stages, counts] = await Promise.all([leadStageService.list(args.entity_type), leadStageService.leadCounts(args.entity_type)]);
      return stages.map((s) => ({ ...s, lead_count: counts.get(s.name) ?? 0 }));
    },
    crmLeadFunnel: (_p: unknown, args: { input?: FunnelInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return leadFunnelService.funnel(args.input ?? {});
    },
    crmLeadStatus: (_p: unknown, args: { entity_type: CrmLeadEntityType; id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return leadStatusService.state(args.entity_type, args.id);
    },
  },
  Mutation: {
    setCrmLeadStatus: (_p: unknown, args: { entity_type: CrmLeadEntityType; id: string; lead_status: string }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return leadStatusService.set(args.entity_type, args.id, args.lead_status);
    },
    saveCrmLeadStages: async (_p: unknown, args: { input: SaveStagesInput }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, RW);
      const stages = await saveLeadStages(args.input, user.id);
      const counts = await leadStageService.leadCounts(args.input.entity_type);
      return stages.map((s) => ({ ...s, lead_count: counts.get(s.name) ?? 0 }));
    },
    crmLeadFunnelInsights: (_p: unknown, args: { input?: FunnelInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return leadFunnelAi.insights(args.input ?? {});
    },
    suggestCrmLeadStages: (_p: unknown, args: { entity_type: CrmLeadEntityType; goal?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return leadFunnelAi.suggestStages(args.entity_type, args.goal);
    },
  },
};
