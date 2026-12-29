import type { AdsConfig } from '../boost/boost.config';
import { bearer, socialJson, withQuery } from '../providers/http';
import { FACEBOOK_SERVICE, graphUrl } from '../providers/meta';

/**
 * Read-only calls to the Marketing API. There is no POST or DELETE here, so
 * nothing that reports on ads can create, start or change one. The token goes
 * in the Authorization header, never in an address that could be logged.
 */

export const PAGE_SIZE = 100;
/** A backstop: a hundred pages is ten thousand rows. */
export const MAX_PAGES = 100;

export const adsGet = <T>(config: AdsConfig, path: string, params: Record<string, string>): Promise<T> =>
  socialJson<T>(FACEBOOK_SERVICE, withQuery(graphUrl(config.version, path), params), { headers: bearer(config.token) });

interface Page<T> {
  data?: T[];
  paging?: { next?: string; cursors?: { after?: string } };
}

/**
 * Every row of a list, page by page, following Meta's cursor. `paging.next` is
 * only asked whether there is more: the address it holds carries the token.
 */
export async function adsList<T>(config: AdsConfig, path: string, params: Record<string, string>, after = '', page = 1): Promise<T[]> {
  const body = await adsGet<Page<T>>(config, path, { ...params, limit: String(PAGE_SIZE), ...(after ? { after } : {}) });
  const rows = body.data ?? [];
  const next = body.paging?.next ? (body.paging.cursors?.after ?? '') : '';
  if (!next) return rows;
  // A history cut off part way would pass for the whole of it, so it is refused.
  if (page >= MAX_PAGES) throw new Error(`Meta has more than ${MAX_PAGES * PAGE_SIZE} rows at ${path}; nothing was saved`);
  return [...rows, ...(await adsList<T>(config, path, params, next, page + 1))];
}
