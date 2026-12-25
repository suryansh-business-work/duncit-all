import { executeAsUser, type UserCaller } from '@utils/execute-as-user';
import { logs } from '@observability/log';
import { GLOBAL_SEARCH_RATE_LIMIT_CLIENT, PROVIDER_TIMEOUT_MS } from './globalSearch.constants';
import { documentFor } from './globalSearch.document';
import { rankHits } from './globalSearch.rank';
import type { SearchHit, SearchProvider, SearchRow } from './globalSearch.types';

/** Codes that mean "this person may not read that list" — expected, not a fault. */
const NOT_ALLOWED = new Set(['FORBIDDEN', 'UNAUTHENTICATED']);
const MAX_TITLE = 160;
const MAX_SUBTITLE = 200;
/** A result opens a page of the portal: a rooted path, never `//host` or a scheme. */
const SAFE_PATH = /^\/(?![/\\])[^\s]*$/;

export type ProviderOutcome =
  | { kind: 'ok'; provider: SearchProvider; hits: SearchHit[]; total: number }
  | { kind: 'skipped'; provider: SearchProvider }
  | { kind: 'failed'; provider: SearchProvider; reason: string };

const clip = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const clean = (value: string | null | undefined): string => (typeof value === 'string' ? value.trim() : '');

/** One row as a hit, or null when it has no headline, no id or no page of its own. */
export function toHit(provider: SearchProvider, row: SearchRow): SearchHit | null {
  const id = row.id == null ? '' : String(row.id);
  const title = clean(provider.title(row));
  const path = clean(provider.path(row));
  if (!id || !title || !SAFE_PATH.test(path)) return null;
  const subtitle = clean(provider.subtitle?.(row));
  return {
    id,
    provider: provider.key,
    portal: provider.portal,
    title: clip(title, MAX_TITLE),
    subtitle: subtitle ? clip(subtitle, MAX_SUBTITLE) : null,
    path,
  };
}

function hitsOf(provider: SearchProvider, rows: readonly SearchRow[]): SearchHit[] {
  const hits: SearchHit[] = [];
  for (const row of rows) {
    try {
      const hit = toHit(provider, row);
      if (hit) hits.push(hit);
    } catch (error) {
      // A row the provider cannot read is dropped, but a provider that keeps doing it is a bug to fix.
      logs.server.warn('globalSearch', 'rowSkipped', { provider: provider.key, error });
    }
  }
  return hits;
}

const timeout = (ms: number) =>
  new Promise<'timeout'>((resolve) => {
    setTimeout(() => resolve('timeout'), ms).unref();
  });

/**
 * Reads one provider's list as the signed-in person. Never rejects: the three
 * outcomes are rows, "not allowed for you" (skipped) and a fault (failed, logged
 * and counted so the search box can say some sources did not answer).
 */
async function readProvider(caller: UserCaller, provider: SearchProvider, term: string, perGroup: number): Promise<ProviderOutcome> {
  try {
    const result = await Promise.race([
      executeAsUser(
        { ...caller, client: GLOBAL_SEARCH_RATE_LIMIT_CLIENT },
        // Read twice what is shown, so ranking the best matches first has something to choose from.
        { document: documentFor(provider), variables: { query: { search: term, page: 1, page_size: Math.min(perGroup * 2, 20) } } }
      ),
      timeout(PROVIDER_TIMEOUT_MS),
    ]);
    if (result === 'timeout') {
      logs.server.warn('globalSearch', 'timeout', { provider: provider.key });
      return { kind: 'failed', provider, reason: 'TIMEOUT' };
    }
    const code = result.errors?.[0]?.extensions?.code;
    if (typeof code === 'string' && NOT_ALLOWED.has(code)) return { kind: 'skipped', provider };
    const page = (result.data as Record<string, { rows?: SearchRow[]; total?: number } | null> | null | undefined)?.[provider.table];
    if (result.errors?.length || !page) {
      logs.server.warn('globalSearch', 'providerFailed', { provider: provider.key, code: typeof code === 'string' ? code : 'UNKNOWN' });
      return { kind: 'failed', provider, reason: typeof code === 'string' ? code : 'UNKNOWN' };
    }
    const hits = rankHits(hitsOf(provider, page.rows ?? []), term).slice(0, perGroup);
    return { kind: 'ok', provider, hits, total: Math.max(page.total ?? 0, hits.length) };
  } catch (error) {
    logs.server.error('globalSearch', 'providerThrew', { provider: provider.key, error });
    return { kind: 'failed', provider, reason: 'EXCEPTION' };
  }
}

/** readProvider, and how long it took (never what was typed), so a slow source can be found. */
export async function runProvider(caller: UserCaller, provider: SearchProvider, term: string, perGroup: number): Promise<ProviderOutcome> {
  const started = Date.now();
  const outcome = await readProvider(caller, provider, term, perGroup);
  logs.server.info('globalSearch', 'providerTime', { provider: provider.key, ms: Date.now() - started, outcome: outcome.kind });
  return outcome;
}
