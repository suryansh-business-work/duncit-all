import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { consoleReaders } from '@modules/portals/console-access';
import type { TableQueryInput } from '@utils/table-query';
import { externalVenue, externalVenuePodsTable, externalVenuesTable } from './externalVenue.service';

/** Follows the Venues console, whose list this is. */
const READ = consoleReaders('VENUE');

export const externalVenueResolvers = {
  Query: {
    externalVenuesTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, READ);
      return externalVenuesTable(args.query);
    },
    externalVenue: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, READ);
      return externalVenue(args.id);
    },
    externalVenuePodsTable: (
      _p: unknown,
      args: { id: string; query?: TableQueryInput | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, READ);
      return externalVenuePodsTable(args.id, args.query);
    },
  },
};
