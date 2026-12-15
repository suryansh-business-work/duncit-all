import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import { leadDashboardService, type DashboardInput } from './leadDashboard.service';
import { myActivityService, type MyActivityInput } from './myActivity.service';

const RW = [...CRM_RW];

export const leadDashboardResolvers = {
  Query: {
    crmLeadsDashboard: (_p: unknown, args: { input?: DashboardInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, RW);
      return leadDashboardService.dashboard(args.input ?? {});
    },
    // Always the caller's own activity: the user id comes from the session, never from the input.
    crmMyActivity: (_p: unknown, args: { input: MyActivityInput }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, RW);
      return myActivityService.myActivity(user.id, args.input);
    },
  },
};
