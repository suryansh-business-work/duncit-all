import { escapeRegExp } from '@utils/regex';
import { exactMatches } from './search.match';
import { SEARCH_ENTITIES } from './search.registry';
import { modelOf } from './search.write';

const SAMPLE_CHARS = 6;

export interface SearchComparison {
  compared: number;
  /** Searches where OpenSearch and MongoDB did not find the same records. */
  different: number;
  missing: number;
  extra: number;
  opensearch_ms: number;
  mongo_ms: number;
}

const average = (total: number, count: number): number => (count > 0 ? Math.round((total / count) * 10) / 10 : 0);

/** A piece out of the middle of a stored value, as somebody might type it. */
function pieceOf(value: string): string {
  const text = value.trim();
  const at = Math.max(0, Math.floor((text.length - SAMPLE_CHARS) / 2));
  return text.slice(at, at + SAMPLE_CHARS).trim();
}

/**
 * Ask OpenSearch and MongoDB the same searches and count where they disagree.
 *
 * The searches are pieces of real stored values, picked at random, so the check
 * covers what is actually in the collection. The text itself is never returned
 * or logged: it can be somebody's name or number.
 */
export async function compareSearch(entity: string, samples: number): Promise<SearchComparison> {
  const { collection } = modelOf(entity);
  const result = { compared: 0, different: 0, missing: 0, extra: 0, opensearch_ms: 0, mongo_ms: 0 };
  // Only a top-level text field can be read back without walking arrays, and the matching is the same for every field.
  const fields = SEARCH_ENTITIES[entity].fields.filter((field) => !field.includes('.'));
  for (const field of fields) {
    const rows = await collection.aggregate([{ $match: { [field]: { $type: 'string', $ne: '' } } }, { $sample: { size: samples } }, { $project: { [field]: 1 } }]).toArray();
    for (const row of rows) {
      const term = pieceOf(String([row[field]].flat()[0]));
      if (!term) continue;
      const started = performance.now();
      const indexed = new Set(await exactMatches(entity, [field], term));
      const between = performance.now();
      const stored = await collection.find({ [field]: new RegExp(escapeRegExp(term), 'i') }, { projection: { _id: 1 } }).toArray();
      result.mongo_ms += performance.now() - between;
      result.opensearch_ms += between - started;
      const missing = stored.filter((doc) => !indexed.has(String(doc._id))).length;
      const extra = indexed.size - (stored.length - missing);
      result.compared += 1;
      result.missing += missing;
      result.extra += extra;
      if (missing + extra > 0) result.different += 1;
    }
  }
  return { ...result, opensearch_ms: average(result.opensearch_ms, result.compared), mongo_ms: average(result.mongo_ms, result.compared) };
}
