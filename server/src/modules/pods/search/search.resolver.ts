import { searchService, type DiscoveryInput } from './search.service';
import { viewerInterests } from '@modules/pods/category/category.interests';
import type { GraphQLContext } from '@context';

export const searchResolvers = {
  Query: {
    searchDiscovery: async (
      _p: unknown,
      args: { input?: DiscoveryInput | null },
      ctx: GraphQLContext,
    ) => searchService.discovery(args.input ?? {}, ctx.user?.id ?? null, await viewerInterests(ctx)),
    searchSuggestions: (_p: unknown, args: { query: string; limit?: number | null }) =>
      searchService.suggestions(args.query, args.limit ?? 8),
  },
};
