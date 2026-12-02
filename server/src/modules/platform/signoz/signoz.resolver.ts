import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { LOG_READ } from '@modules/platform/telemetry/telemetry.resolver';
import type { SignozFilterInput, SignozLogsInput } from './signoz.input';
import { signozService } from './signoz.service';

// The people who read the log tables in the Logs and Tests consoles read SigNoz
// too: the same records, kept longer and with every surface's warnings.
export const signozResolvers = {
  Query: {
    signozStatus: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return signozService.status();
    },
    signozLogs: (_p: unknown, args: { input?: SignozLogsInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return signozService.logs(args.input);
    },
    signozSummary: (_p: unknown, args: { input?: SignozFilterInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return signozService.summary(args.input);
    },
    signozDashboards: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return signozService.dashboards();
    },
  },
};
