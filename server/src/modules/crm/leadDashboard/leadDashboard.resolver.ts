import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import { leadDashboardService, type DashboardInput } from './leadDashboard.service';

const RW = [...CRM_RW];

export const leadDashboardResolvers = {
  Query: {
    crmLeadsDashboard: (_p: unknown, args: { input?: DashboardInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return leadDashboardService.dashboard(args.input ?? {});
    },
  },
};
