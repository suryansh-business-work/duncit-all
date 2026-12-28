import { Types, type Aggregate, type Query, type Schema } from 'mongoose';
import { matchIds } from './search.match';
import { rewriteFilter, searchesText, type Filter } from './search.rewrite';
import { SEARCH_ENTITIES } from './search.registry';
import { searchMetrics } from './search.metrics';
import { answersSearch, searchMode } from './search.state';

/**
 * Sends every text search to OpenSearch, wherever in the server it is written.
 *
 * Search boxes all end the same way: an escaped regex in a Mongoose filter, read
 * by scanning the collection. This one hook swaps that condition for the ids
 * OpenSearch matched and leaves the rest of the filter, the sort and the page to
 * MongoDB. So access rules, hidden and deleted records, totals and response
 * shapes are decided exactly where they were, and an index that is a second
 * behind can never show a record its filter would refuse.
 *
 * Writes and single-record lookups (a sign-in, a duplicate check) are not hooked, and a read that decides what to delete opts out with
 * the `searchInMongo` query option: those must act on what is stored now.
 */
async function indexed(name: string, filter: Filter): Promise<Filter | null> {
  if (searchMode() !== 'OPENSEARCH' || !searchesText(filter)) return null;
  if (!answersSearch(name)) {
    if (!Object.hasOwn(SEARCH_ENTITIES, name)) searchMetrics.notIndexed(name, '*');
    return null;
  }
  return rewriteFilter(name, SEARCH_ENTITIES[name], filter, async (fields, term) => {
    const ids = await matchIds(name, fields, term);
    return ids.map((id) => (Types.ObjectId.isValid(id) && id.length === 24 ? Types.ObjectId.createFromHexString(id) : id));
  });
}

export function searchPlugin(schema: Schema): void {
  schema.pre(['find', 'countDocuments', 'distinct'], async function searchFirst(this: Query<unknown, unknown>) {
    if ((this.getOptions() as { searchInMongo?: boolean }).searchInMongo) return;
    const next = await indexed(this.model.modelName, this.getFilter());
    if (next) this.setQuery(next);
  });

  schema.pre('aggregate', async function searchFirst(this: Aggregate<unknown>) {
    // Only the first stage reads the stored records; a later $match sees rows an earlier stage made.
    const first = this.pipeline()[0] as { $match?: Filter } | undefined;
    if (!first?.$match) return;
    const next = await indexed(this.model().modelName, first.$match);
    if (next) first.$match = next;
  });
}
