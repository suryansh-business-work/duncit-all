import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { searchClient } from './search.config';
import { aliasOf, indexField } from './search.mapping';
import { searchMetrics } from './search.metrics';
import { SEARCH_ENTITIES } from './search.registry';
import { searchSynonyms } from './search.state';

/** Records read per request; OpenSearch's own ceiling for one page. */
const PAGE = 10_000;
/** Most records one search may match. Past it the newest are kept and the search is counted as capped. */
export const MAX_MATCHES = 50_000;
/** A near match is a guess, so only the best of them are offered. */
const MAX_NEAR = 200;
/** Long enough to share one answer between a page's rows, its count and a repeated keystroke. */
const CACHE_MS = 2_000;
const CACHE_ENTRIES = 500;
const MAX_WORDS = 8;

type Clause = Record<string, unknown>;
const anyOf = (should: Clause[]): Clause => ({ bool: { should, minimum_should_match: 1 } });

/** The typed text anywhere inside a field, whatever its case: what MongoDB's own search did. */
export function exactQuery(fields: readonly string[], term: string): Clause {
  const value = `*${term.replaceAll(/[\\*?]/g, String.raw`\$&`)}*`;
  return { bool: { filter: [anyOf(fields.map((path) => ({ wildcard: { [indexField(path)]: { value, case_insensitive: true } } })))] } };
}

/** The other words of every synonym group the search names. */
function synonymsOf(term: string): string[] {
  const typed = term.toLowerCase();
  const words = new Set(typed.split(/\s+/));
  const named = searchSynonyms().filter((group) => group.some((word) => word.toLowerCase() === typed || words.has(word.toLowerCase())));
  return [...new Set(named.flat())];
}

/** Every word near-spelled in some field, or a synonym said outright. */
export function nearQuery(fields: readonly string[], term: string): Clause {
  const on = (kind: 'near' | 'sounds', boost = '') => fields.map((path) => `${indexField(path)}.${kind}${boost}`);
  const words = term.split(/\s+/).filter(Boolean).slice(0, MAX_WORDS);
  const word = (query: string): Clause =>
    anyOf([
      { multi_match: { query, fields: on('near', '^2'), fuzziness: 'AUTO', prefix_length: 1, max_expansions: 30 } },
      { multi_match: { query, fields: on('sounds'), fuzziness: 'AUTO', prefix_length: 1, max_expansions: 30 } },
    ]);
  const said = synonymsOf(term).map((query) => ({ multi_match: { query, fields: on('near', '^4'), type: 'phrase' } }));
  return anyOf([{ bool: { must: words.map(word) } }, ...said]);
}

interface Hit {
  sort?: unknown[];
  fields?: { id?: string[] };
}

async function page(entity: string, body: Clause): Promise<Hit[]> {
  const { body: answer } = await searchClient().search({
    index: aliasOf(entity),
    body: { _source: false, stored_fields: '_none_', docvalue_fields: ['id'], track_total_hits: false, ...body },
  });
  return answer.hits.hits as Hit[];
}

const idsOf = (hits: readonly Hit[]): string[] => hits.flatMap((hit) => hit.fields?.id ?? []);

/** Every record holding the text, newest first. */
export async function exactMatches(entity: string, fields: readonly string[], term: string): Promise<string[]> {
  const query = exactQuery(fields, term);
  const ids: string[] = [];
  let after: unknown[] | undefined;
  do {
    const hits = await page(entity, {
      query,
      size: PAGE,
      sort: [{ created: 'desc' }, { id: 'desc' }],
      ...(after ? { search_after: after } : {}),
    });
    ids.push(...idsOf(hits));
    after = hits.length === PAGE ? hits.at(-1)?.sort : undefined;
  } while (after && ids.length < MAX_MATCHES);
  return ids;
}

async function ask(entity: string, fields: readonly string[], term: string): Promise<string[]> {
  const startedAt = performance.now();
  try {
    let ids = await exactMatches(entity, fields, term);
    // A number that matches nothing is a wrong number, not a near spelling of another.
    const near = ids.length === 0 && Boolean(SEARCH_ENTITIES[entity].near) && term.length > 2 && !/\d/.test(term);
    if (near) ids = idsOf(await page(entity, { query: nearQuery(fields, term), size: MAX_NEAR }));
    searchMetrics.answered(entity, performance.now() - startedAt, {
      found: ids.length,
      near: near && ids.length > 0,
      capped: ids.length >= MAX_MATCHES,
    });
    return ids;
  } catch (error) {
    searchMetrics.failed();
    logs.server.error('search', 'match', { error, entity, msg: `search of ${entity} failed` });
    // Said, not hidden behind a scan of the whole collection: during an outage those scans are what takes the database down too.
    throw new GraphQLError('Search is not available right now. Please try again in a minute.', { extensions: { code: 'SEARCH_UNAVAILABLE' } });
  }
}

const recent = new Map<string, { at: number; ids: Promise<string[]> }>();

/**
 * The ids of the records whose text matches, for one registered entity.
 *
 * Ids only, and never an answer by themselves: the caller's own MongoDB filter
 * (who may see what, hidden, deleted, status) still decides which are returned.
 * That is also why the answer may be shared between people.
 */
export function matchIds(entity: string, fields: readonly string[], term: string): Promise<string[]> {
  const key = JSON.stringify([entity, fields, term]);
  const hit = recent.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    searchMetrics.cacheHit();
    return hit.ids;
  }
  const ids = ask(entity, fields, term);
  recent.delete(key);
  recent.set(key, { at: Date.now(), ids });
  if (recent.size > CACHE_ENTRIES) recent.delete(recent.keys().next().value as string);
  ids.catch(() => recent.delete(key));
  return ids;
}

export const clearMatchCache = (): void => recent.clear();
