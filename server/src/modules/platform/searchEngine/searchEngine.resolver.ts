import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { RUNTIME_HEALTH_READ } from '@modules/platform/runtimeHealth/runtimeHealth.resolver';
import type { SearchMode } from '@services/search/search.model';
import { searchEngineService } from './searchEngine.service';

/** Tech > Search: the same Tech managers who read Runtime Health. */
const tech = <Args, Result>(answer: (args: Args) => Result) =>
  (_p: unknown, args: Args, ctx: GraphQLContext): Result => {
    requireRole(ctx, RUNTIME_HEALTH_READ);
    return answer(args);
  };

export const searchEngineResolvers = {
  Query: {
    searchEngineOverview: tech(() => searchEngineService.overview()),
    searchEngineCompare: tech((args: { entity: string }) => searchEngineService.compare(args.entity)),
  },
  Mutation: {
    setSearchEngineMode: tech((args: { mode: SearchMode }) => searchEngineService.setMode(args.mode)),
    setSearchEngineSynonyms: tech((args: { groups: string[][] }) => searchEngineService.setSynonyms(args.groups)),
    rebuildSearchIndexes: tech((args: { entities?: string[] | null }) => searchEngineService.rebuild(args.entities)),
    rollBackSearchIndex: tech((args: { entity: string }) => searchEngineService.rollBack(args.entity)),
    retrySearchFailures: tech(() => searchEngineService.retryFailures()),
  },
};
