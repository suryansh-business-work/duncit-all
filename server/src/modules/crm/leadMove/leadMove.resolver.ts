import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { auditActorName } from '@utils/audit-actor';
import type { TableQueryInput } from '@utils/table-query';
import { leadTypeOf, moveLeads, type MoveInput } from './leadMove.service';
import { leadsToMove } from './leadMove.list';

/**
 * Who may move CRM leads between types: the CRM's own managers, and the
 * marketing manager whose console hosts the Move leads tool (the same people
 * who may hand a marketing lead to the CRM). Editors and everyone else are
 * refused here, whatever a page or an MCP client shows.
 */
export const LEAD_MOVE_ROLES = ['SUPER_ADMIN', 'CRM_MANAGER', 'MARKETING_MANAGER'];

export const leadMoveResolvers = {
  Query: {
    crmLeadsToMove(_p: unknown, args: { entity_type: string; query?: TableQueryInput | null }, ctx: GraphQLContext) {
      requireRole(ctx, LEAD_MOVE_ROLES);
      return leadsToMove(leadTypeOf(args.entity_type, 'entity_type'), args.query);
    },
  },
  Mutation: {
    async moveCrmLeads(_p: unknown, args: { input: MoveInput }, ctx: GraphQLContext) {
      const user = requireRole(ctx, LEAD_MOVE_ROLES);
      return moveLeads(args.input, { id: user.id, name: (await auditActorName(user.id)) || user.email || '' });
    },
  },
};
