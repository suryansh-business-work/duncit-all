/**
 * The header search's page matching and limits, shared by the portals (the
 * shell's search dialog) and the CRM app, so both rank the same pages in the
 * same order and ask the server the same way.
 */

/** A page of a console as the matcher reads it. */
export interface SearchablePage {
  label: string;
  section?: string;
  keywords?: string[];
  path: string;
}

/** The text must be at least this long before the server is asked (the server refuses less). */
export const MIN_SEARCH_CHARS = 2;
/** The box waits this long after the last key before it searches. */
export const SEARCH_DEBOUNCE_MS = 300;
/** Records shown per kind of record. */
export const RECORDS_PER_GROUP = 5;
/** Pages of the console the person is in, and of the other consoles, shown at most. */
export const HERE_PAGE_LIMIT = 6;
export const OTHER_PAGE_LIMIT = 5;

const WORD_BREAK = /[\s\-_/.›]+/;

/** Text a page can be found by: its name, the menu path above it, its extra words and its address. */
const haystack = (page: SearchablePage): string =>
  [page.label, page.section ?? '', ...(page.keywords ?? []), page.path].join(' ').toLowerCase();

/**
 * How well one typed word fits a page: 0 the name starts with it, 1 a word of
 * the name does, 2 the name holds it, 3 only the menu path, words or address
 * hold it; null when nothing does.
 */
function wordScore(label: string, text: string, word: string): number | null {
  const name = label.toLowerCase();
  if (name.startsWith(word)) return 0;
  if (name.split(WORD_BREAK).some((part) => part.startsWith(word))) return 1;
  if (name.includes(word)) return 2;
  return text.includes(word) ? 3 : null;
}

/** Every typed word must fit; the page's score is the sum of how well each does. Lower is better. */
export function scorePage(page: SearchablePage, query: string): number | null {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const text = haystack(page);
  let total = 0;
  for (const word of words) {
    const score = wordScore(page.label, text, word);
    if (score === null) return null;
    total += score;
  }
  return total;
}

/** The best `limit` pages for the typed words, best first; equal scores keep their menu order. */
export function matchPages<T extends SearchablePage>(
  pages: readonly T[],
  query: string,
  limit: number
): T[] {
  return pages
    .map((page, index) => ({ page, index, score: scorePage(page, query) }))
    .filter((entry): entry is { page: T; index: number; score: number } => entry.score !== null)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.page);
}
