/**
 * Addresses of the site search: /search/<words-with-dashes>, never %20 or +.
 *
 * One built page (pages/search.astro) draws every search; the HTML server
 * (server/main.ts) serves it at each search's own address and moves any other
 * spelling of a search (/search?q=board games, /search/Board%20Games) there.
 */
import { WORD_SEPARATORS } from '@duncit/regex';

export const SEARCH_PATH = '/search';
/** The longest slug an address carries; the API refuses more than 120 characters. */
export const MAX_SLUG_CHARS = 80;
/** The API refuses a search shorter than this. */
export const MIN_SEARCH_CHARS = 2;

/** What was typed as a slug: lower case, words joined by dashes, any script kept. */
export function searchSlug(query: string): string {
  const words = query.normalize('NFKC').toLowerCase().split(WORD_SEPARATORS).filter(Boolean);
  const slug = words.join('-').slice(0, MAX_SLUG_CHARS);
  return slug.endsWith('-') ? slug.slice(0, -1) : slug;
}

/** The words a slug stands for, as they are searched and shown. */
export const queryFromSlug = (slug: string): string => slug.split('-').filter(Boolean).join(' ');

/** A search's own address. Letters outside ASCII are encoded, as an HTTP header needs. */
export function searchPath(query: string): string {
  const slug = searchSlug(query);
  return slug ? `${SEARCH_PATH}/${encodeURI(slug)}` : SEARCH_PATH;
}

const SEARCH_AREA = /^\/search(?:\/(.*))?$/;

const decoded = (raw: string): string => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return '';
  }
};

/** The search an address names: its slug, else the `?q=` a plain form sends. '' for none. */
export function searchTextFrom(pathname: string, search: string): string {
  const rest = SEARCH_AREA.exec(pathname)?.[1];
  const named = rest ? decoded(rest) : '';
  return queryFromSlug(searchSlug(named || (new URLSearchParams(search).get('q') ?? '')));
}

/** What the server does with an address: not a search, serve the page, or move to the slug. */
export type SearchAnswer = 'NONE' | 'PAGE' | { redirect: string };

export function searchAnswer(pathname: string, search: string): SearchAnswer {
  const match = SEARCH_AREA.exec(pathname);
  if (!match) return 'NONE';
  const rest = match[1] ?? '';
  const params = new URLSearchParams(search);
  const asked = params.get('q');
  if (!rest && asked === null) return 'PAGE';
  // Without a slug in the path, `q` is there: a bare address was answered above.
  const slug = searchSlug(rest ? decoded(rest) : (asked as string));
  if (rest && slug && decoded(rest) === slug) return 'PAGE';
  params.delete('q');
  const query = params.toString();
  const suffix = query ? `?${query}` : '';
  return { redirect: `${searchPath(slug)}${suffix}` };
}
