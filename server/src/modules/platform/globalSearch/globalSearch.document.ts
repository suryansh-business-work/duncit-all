import { parse, type DocumentNode } from 'graphql';
import type { SearchProvider } from './globalSearch.types';

/** The read a provider runs: its table query, only the fields it selects, and the total. */
export const providerQueryText = (provider: SearchProvider): string =>
  `query GlobalSearch($query: TableQueryInput) { ${provider.table}(query: $query) { rows { ${provider.select} } total } }`;

const cache = new Map<string, DocumentNode>();

/** One parsed document per provider for the life of the process — the SDL does not change at runtime. */
export function documentFor(provider: SearchProvider): DocumentNode {
  let document = cache.get(provider.key);
  if (!document) {
    document = parse(providerQueryText(provider));
    cache.set(provider.key, document);
  }
  return document;
}
