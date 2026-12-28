import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { financeDatabaseService } from './financeDatabase.service';

/** Every payment of every city is in here, so a role that sees only its own city does not get in. */
export const FINANCE_DATABASE_READ = ['SUPER_ADMIN', 'FINANCE_MANAGER'];

export const financeDatabaseResolvers = {
  Query: {
    financeDatabase: (_p: unknown, _args: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_DATABASE_READ);
      return financeDatabaseService.overview();
    },
    financeDatabaseRows: (_p: unknown, args: { table: string; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_DATABASE_READ);
      return financeDatabaseService.rows(args.table, args.query);
    },
  },
};
