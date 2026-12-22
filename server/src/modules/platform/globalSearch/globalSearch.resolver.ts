import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import type { UserCaller } from '@utils/execute-as-user';
import { watchClientPresence } from '@utils/clientPresence';
import { globalSearchApollo } from './globalSearch.apollo';
import { askGlobalSearchAi } from './globalSearch.ai';
import { cleanSearchText, clampPerGroup } from './globalSearch.query';
import { searchEverywhere } from './globalSearch.service';

/** The reads run as the signed-in person, through the same Apollo server as any console request. */
function callerOf(ctx: GraphQLContext): UserCaller {
  return {
    apollo: globalSearchApollo(),
    user: requireAuth(ctx),
    req: ctx.req,
    res: ctx.res,
    isClientGone: watchClientPresence(ctx.res),
  };
}

/**
 * Signed in only. There is no role gate of its own on purpose: every kind of
 * record is read through its console's own list resolver, so the roles, scopes
 * and ownership rules that decide what a list shows decide this too.
 */
export const globalSearchResolvers = {
  Query: {
    globalSearch: (_p: unknown, args: { query: string; portals?: string[] | null; per_group?: number | null }, ctx: GraphQLContext) =>
      searchEverywhere({
        caller: callerOf(ctx),
        user: requireAuth(ctx),
        text: cleanSearchText(args.query),
        perGroup: clampPerGroup(args.per_group),
        portals: args.portals,
      }),
    globalSearchAi: (_p: unknown, args: { question: string; per_group?: number | null }, ctx: GraphQLContext) =>
      askGlobalSearchAi({
        caller: callerOf(ctx),
        user: requireAuth(ctx),
        question: args.question,
        perGroup: clampPerGroup(args.per_group),
      }),
  },
};
