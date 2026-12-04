import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { runtimeHealthService } from './runtimeHealth.service';

/**
 * Tech > Runtime Health. Tech managers only: the error messages and stacks it
 * returns are engineering detail (who hit them is never included).
 */
export const RUNTIME_HEALTH_READ = ['SUPER_ADMIN', 'TECH_MANAGER'];

type HoursArgs = { hours?: number | null };

export const runtimeHealthResolvers = {
  Query: {
    runtimeHealthOverview: (_p: unknown, args: HoursArgs, ctx: GraphQLContext) => {
      requireRole(ctx, RUNTIME_HEALTH_READ);
      return runtimeHealthService.overview(args.hours);
    },
    runtimeHealthRouteErrors: (
      _p: unknown,
      args: HoursArgs & { source: string; page: string },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, RUNTIME_HEALTH_READ);
      return runtimeHealthService.routeErrors(args.source, args.page, args.hours);
    },
  },
};
