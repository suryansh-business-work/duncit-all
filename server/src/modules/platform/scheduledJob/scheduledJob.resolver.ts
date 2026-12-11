import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { RUNTIME_HEALTH_READ } from '@modules/platform/runtimeHealth/runtimeHealth.resolver';
import { listScheduledJobs } from './scheduledJob.service';

/** The scheduled-job run log: the same Tech managers who read Runtime Health (error text is engineering detail). */
export const scheduledJobResolvers = {
  Query: {
    scheduledJobs: (_p: unknown, args: { failing_only?: boolean | null }, ctx: GraphQLContext) => {
      requireRole(ctx, RUNTIME_HEALTH_READ);
      return listScheduledJobs(args.failing_only === true);
    },
  },
};
