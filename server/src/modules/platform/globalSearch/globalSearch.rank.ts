import type { SearchHit } from './globalSearch.types';

/** Lower is better: exact headline, headline starts with it, a word starts with it, then anywhere. */
function score(hit: SearchHit, term: string): number {
  const title = hit.title.toLowerCase();
  const sub = (hit.subtitle ?? '').toLowerCase();
  if (title === term) return 0;
  if (title.startsWith(term)) return 1;
  if (title.split(/[\s\-_/.@]+/).some((word) => word.startsWith(term))) return 2;
  if (title.includes(term)) return 3;
  return sub.includes(term) ? 4 : 5;
}

/**
 * Best match first. The table reads come back newest-first, which is right for a
 * list and wrong for a search ("Cafe" should put "Cafe" above "Old Cafe Road").
 * The sort is stable, so equal matches keep the table's own (recent-first) order.
 */
export function rankHits(hits: readonly SearchHit[], term: string): SearchHit[] {
  const needle = term.trim().toLowerCase();
  return hits
    .map((hit, index) => ({ hit, index, rank: score(hit, needle) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ hit }) => hit);
}
