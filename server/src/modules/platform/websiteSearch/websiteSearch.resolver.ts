import { websiteSearchService } from './websiteSearch.service';
import type { WebsiteSearchKind } from './websiteSearch.types';

export const websiteSearchResolvers = {
  Query: {
    // Public and cached by its arguments: it must never read the caller.
    websiteSearch: (_p: unknown, args: { query: string; kind?: WebsiteSearchKind | null; limit?: number | null }) =>
      websiteSearchService.search(args),
  },
};
