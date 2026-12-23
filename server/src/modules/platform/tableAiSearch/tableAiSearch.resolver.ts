import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { tableAiSearchService, type TableAiSearchArgs } from './tableAiSearch.service';

/**
 * Every signed-in person, not a role list: the call reads no rows. Whatever
 * filters it returns are run by the table's own query, as that person, so that
 * table's access rules decide what they see.
 */
export const tableAiSearchResolvers = {
  Query: {
    tableAiSearch: (_p: unknown, args: TableAiSearchArgs, ctx: GraphQLContext) =>
      tableAiSearchService.interpret(requireAuth(ctx), args),
  },
};
