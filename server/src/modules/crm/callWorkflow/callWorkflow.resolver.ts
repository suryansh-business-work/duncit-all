import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { CRM_RW, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { callWorkflowService, type CallWorkflowFilter } from './callWorkflow.service';

/** The same seats that manage the Static Content prompts (callPrompt.resolver.ts). */
const RW = [...CRM_RW];

export const callWorkflowResolvers = {
  Query: {
    crmCallWorkflows: (_p: unknown, args: { filter?: CallWorkflowFilter | null }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return callWorkflowService.list(args.filter ?? {});
    },
    crmCallWorkflow: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return callWorkflowService.get(args.id);
    },
    crmCallWorkflowPreview: (_p: unknown, args: { id: string; entity_type: CrmLeadEntityType; lead_id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, RW);
      return callWorkflowService.preview(args, user.id);
    },
  },
  Mutation: {
    saveCrmCallWorkflow: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, RW);
      return callWorkflowService.save(args.input, user.id);
    },
    setCrmCallWorkflowActive: (_p: unknown, args: { id: string; is_active: boolean }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, RW);
      return callWorkflowService.setActive(args.id, args.is_active, user.id);
    },
    deleteCrmCallWorkflow: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return callWorkflowService.remove(args.id);
    },
  },
};
