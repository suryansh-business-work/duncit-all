import { entityFields } from './search.mapping';
import { searchMetrics } from './search.metrics';
import type { SearchEntity } from './search.registry';

export type Filter = Record<string, unknown>;
export type MatchIds = (fields: readonly string[], term: string) => Promise<unknown[]>;

const isObject = (value: unknown): value is Filter =>
  typeof value === 'object' && value !== null && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

/** The plain text a regex source stands for, or null when it is a real pattern. */
function plainText(source: string): string | null {
  let out = '';
  for (let at = 0; at < source.length; at += 1) {
    const char = source[at];
    if (char !== '\\') {
      if ('.*+?^${}()|[]'.includes(char)) return null;
      out += char;
      continue;
    }
    at += 1;
    // `\.` is a dot; `\d`, `\n` and the rest mean something else.
    if (at >= source.length || /[A-Za-z0-9]/.test(source[at])) return null;
    out += source[at];
  }
  return out.trim() === '' ? null : out;
}

/**
 * The text a condition searches for: an escaped, case-blind, unanchored regex,
 * which is how every search box in this codebase reaches MongoDB. Anything else
 * (an exact city, a prefix, a pattern) is a filter and stays one.
 */
export function searchedText(condition: unknown): string | null {
  if (condition instanceof RegExp) return condition.flags === 'i' ? plainText(condition.source) : null;
  if (!isObject(condition) || condition.$options !== 'i' || Object.keys(condition).length !== 2) return null;
  const pattern = condition.$regex;
  if (typeof pattern === 'string') return plainText(pattern);
  return pattern instanceof RegExp ? plainText(pattern.source) : null;
}

interface Search {
  field: string;
  term: string;
}

/** `{ $expr: { $regexMatch } }` over a computed field, such as a member's full name. */
function computedSearch(entity: SearchEntity, expression: unknown): Search | null {
  if (!isObject(expression) || !isObject(expression.$regexMatch)) return null;
  const { input, regex, options } = expression.$regexMatch;
  if (options !== 'i' || typeof regex !== 'string') return null;
  const term = plainText(regex);
  const wanted = JSON.stringify(input);
  const field = Object.entries(entity.computed ?? {}).find(([, computed]) => JSON.stringify(computed.expr) === wanted)?.[0];
  return term && field ? { field, term } : null;
}

function searchOf(name: string, entity: SearchEntity, key: string, condition: unknown): Search | null {
  if (key === '$expr') return computedSearch(entity, condition);
  if (key.startsWith('$')) return null;
  const term = searchedText(condition);
  if (term === null) return null;
  if (entity.fields.includes(key)) return { field: key, term };
  searchMetrics.notIndexed(name, key);
  return null;
}

/** Whether a filter searches text at all. Runs on every read, so it only looks. */
export function searchesText(filter: Filter): boolean {
  return Object.entries(filter).some(([key, value]) => {
    if (key === '$and' || key === '$or') return Array.isArray(value) && value.some((part) => isObject(part) && searchesText(part));
    if (key === '$expr') return isObject(value) && '$regexMatch' in value;
    return searchedText(value) !== null;
  });
}

/** The filter with each text search replaced by the ids that match it. Everything else is left as it was. */
export async function rewriteFilter(name: string, entity: SearchEntity, filter: Filter, matchIds: MatchIds): Promise<Filter> {
  const order = entityFields(entity);
  const idsIn = async (fields: readonly string[], term: string): Promise<Filter> => ({
    _id: { $in: await matchIds([...new Set(fields)].sort((a, b) => order.indexOf(a) - order.indexOf(b)), term) },
  });

  /** Branches looking for the same text are one search over all their fields. */
  const anyBranch = async (branches: readonly unknown[]): Promise<unknown[]> => {
    const byTerm = new Map<string, string[]>();
    const rest: unknown[] = [];
    for (const branch of branches) {
      const entries = isObject(branch) ? Object.entries(branch) : [];
      const search = entries.length === 1 ? searchOf(name, entity, entries[0][0], entries[0][1]) : null;
      if (search) byTerm.set(search.term, [...(byTerm.get(search.term) ?? []), search.field]);
      else rest.push(branch);
    }
    const found = await Promise.all([...byTerm].map(([term, fields]) => idsIn(fields, term)));
    return [...found, ...(await Promise.all(rest.map(whole)))];
  };

  const whole = async (part: unknown): Promise<unknown> => {
    if (!isObject(part) || !searchesText(part)) return part;
    const kept: Filter = {};
    const also: Filter[] = [];
    for (const [key, value] of Object.entries(part)) {
      const search = searchOf(name, entity, key, value);
      if (search) also.push(await idsIn([search.field], search.term));
      else if (key === '$or' && Array.isArray(value)) kept.$or = await anyBranch(value);
      else if (key === '$and' && Array.isArray(value)) kept.$and = await Promise.all(value.map(whole));
      else kept[key] = value;
    }
    if (also.length === 0) return kept;
    return Object.keys(kept).length > 0 ? { $and: [kept, ...also] } : { $and: also };
  };

  return (await whole(filter)) as Filter;
}
