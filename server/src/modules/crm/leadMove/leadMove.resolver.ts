import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { auditActorName } from '@utils/audit-actor';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import type { TableQueryInput } from '@utils/table-query';
import { leadTypeOf, moveLeads, type MoveInput } from './leadMove.service';
import { leadsToMove } from './leadMove.list';

/**
 * Moving CRM leads between types is for the people who work the CRM's leads
 * (CRM_RW), like every other lead write. Everyone else is refused here,
 * whatever a page, the CRM app or an MCP client shows.
 */
export const leadMoveResolvers = {
  Query: {
    crmLeadsToMove(_p: unknown, args: { entity_type: string; query?: TableQueryInput | null }, ctx: GraphQLContext) {
      requireRole(ctx, CRM_RW);
      return leadsToMove(leadTypeOf(args.entity_type, 'entity_type'), args.query);
    },
  },
  Mutation: {
    async moveCrmLeads(_p: unknown, args: { input: MoveInput }, ctx: GraphQLContext) {
      const user = requireRole(ctx, CRM_RW);
      return moveLeads(args.input, { id: user.id, name: (await auditActorName(user.id)) || user.email || '' });
    },
  },
};
