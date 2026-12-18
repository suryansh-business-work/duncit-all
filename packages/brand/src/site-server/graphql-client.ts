/**
 * A website Node HTML server's read side (duncit.com's and the partner
 * site's server/main.ts), against GRAPHQL_URL, which each site's Docker runner
 * sets from the same value its pages were built with.
 *
 * Only the pages whose card cannot be known at build time ask anything, and
 * every answer is TTL-cached in process, so ordinary traffic never touches the
 * network. Every failure degrades to null: the API being slow or down must
 * never stop the site serving its pages.
 */
const GRAPHQL_URL = process.env.GRAPHQL_URL ?? '';

const REQUEST_TIMEOUT_MS = 5000;
const MAX_CACHE_ENTRIES = 200;

interface CacheEntry {
  value: unknown;
  expires: number;
}

const cache = new Map<string, CacheEntry>();

const evictIfFull = (): void => {
  if (cache.size < MAX_CACHE_ENTRIES) return;
  // Full means at least one entry, so there is always an oldest to drop.
  const [oldest] = cache.keys();
  cache.delete(oldest);
};

type Variables = Record<string, unknown>;

/** A GraphQL answer as it came: its data, and the error codes it named. */
export interface GqlOutcome<T> {
  data: T | null;
  codes: string[];
}

async function requestOutcome<T>(query: string, variables?: Variables): Promise<GqlOutcome<T> | null> {
  if (!GRAPHQL_URL) return null;
  try {
    const response = await globalThis.fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { data?: T | null; errors?: { extensions?: { code?: string } }[] };
    return { data: payload.data ?? null, codes: (payload.errors ?? []).map((error) => error.extensions?.code ?? '') };
  } catch {
    return null;
  }
}

async function request<T>(query: string, variables?: Variables): Promise<T | null> {
  const outcome = await requestOutcome<T>(query, variables);
  if (!outcome || outcome.codes.length > 0) return null;
  return outcome.data;
}

/** Null answers are cached too; a deleted post would otherwise re-query on
 * every crawler retry. */
async function cached<T>(key: string, ttlMs: number, ask: () => Promise<T | null>): Promise<T | null> {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T | null;
  const value = await ask();
  evictIfFull();
  cache.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}

export function cachedGql<T>(
  query: string,
  ttlMs: number,
  variables?: Variables
): Promise<T | null> {
  const key = variables ? `${query}${JSON.stringify(variables)}` : query;
  return cached(key, ttlMs, () => request<T>(query, variables));
}

/** Like `cachedGql`, but keeps the error codes, for a caller that must tell "not there" from "not asked". */
export function cachedGqlOutcome<T>(query: string, ttlMs: number, variables: Variables): Promise<GqlOutcome<T> | null> {
  return cached(`outcome:${query}${JSON.stringify(variables)}`, ttlMs, () => requestOutcome<T>(query, variables));
}

/** What a plain address answered: its JSON, or no body when there is nothing there. */
export interface JsonAnswer<T> {
  body: T | null;
}

async function requestJson<T>(url: string): Promise<JsonAnswer<T> | null> {
  try {
    const response = await globalThis.fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (response.status === 404) return { body: null };
    return response.ok ? { body: (await response.json()) as T } : null;
  } catch {
    return null;
  }
}

/** A plain JSON address, cached like the queries; null when it could not be asked. */
export const cachedGet = <T>(url: string, ttlMs: number): Promise<JsonAnswer<T> | null> =>
  cached(url, ttlMs, () => requestJson<T>(url));
