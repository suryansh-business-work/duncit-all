/**
 * Studio search — the one index and ranking behind the Partner console's
 * sidebar and top-bar search and the apps' Studio search bar, so the same
 * words find the same pages in the same order everywhere. It searches every
 * studio the person holds (the one they are in first), plus Help, Gig Jobs and
 * Earn; a result names its studio so a tap can switch to it.
 */
import { STUDIO_SHARED_SECTIONS, studioOptionsFor } from './studio-options';
import type { PartnerStudioMode, StudioOptionItem } from './studio-options.types';

export interface StudioSearchEntry {
  /** The studio the option belongs to; `null` for Help, Gig Jobs and Earn. */
  mode: PartnerStudioMode | null;
  item: StudioOptionItem;
}

/** Resolves a translation key to the person's words. */
export type StudioTranslate = (key: string) => string;

/** A stable id for an entry — what the recent list stores. */
export const studioSearchId = (entry: StudioSearchEntry): string =>
  `${entry.mode ?? 'shared'}:${entry.item.key}`;

/**
 * Every searchable entry for these studios, the current one first. An option
 * that opens the same page in several studios (Verification, Withdrawal) is
 * listed once, under the first studio that has it.
 */
export function studioSearchEntries(
  modes: readonly PartnerStudioMode[],
  roles: readonly string[],
  options: Parameters<typeof studioOptionsFor>[2] & { current?: PartnerStudioMode | null },
): StudioSearchEntry[] {
  const ordered = options.current && modes.includes(options.current)
    ? [options.current, ...modes.filter((mode) => mode !== options.current)]
    : [...modes];
  const seen = new Set<string>();
  const entries: StudioSearchEntry[] = [];
  for (const mode of ordered) {
    for (const item of studioOptionsFor(mode, roles, options)) {
      // `portal` is on every option and names one page, whether or not the apps have a screen for it.
      const page = item.portal;
      if (seen.has(page)) continue;
      seen.add(page);
      entries.push({ mode, item });
    }
  }
  for (const section of STUDIO_SHARED_SECTIONS) {
    for (const item of section.items) entries.push({ mode: null, item });
  }
  return entries;
}

/** Lower case, accents dropped, runs of space and punctuation folded to one space. */
export function normalizeStudioQuery(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const words = (text: string) => normalizeStudioQuery(text).split(' ').filter(Boolean);

/** How well one entry matches the query; 0 = not a match. */
function score(query: string, label: string, hint: string, terms: readonly string[]): number {
  const name = normalizeStudioQuery(label);
  if (name === query) return 120;
  if (name.startsWith(query)) return 100;
  if (words(label).some((word) => word.startsWith(query))) return 80;
  if (name.includes(query)) return 60;
  if (terms.some((term) => term === query)) return 50;
  if (terms.some((term) => term.startsWith(query) || term.includes(query))) return 40;
  if (normalizeStudioQuery(hint).includes(query)) return 20;
  return 0;
}

/**
 * The entries that match, best first; ties keep index order (current studio
 * first, then catalogue order), so every surface lists them identically. An
 * empty query matches nothing — each surface shows recent items instead.
 */
export function searchStudio(
  entries: readonly StudioSearchEntry[],
  query: string,
  t: StudioTranslate,
  limit = 20,
): StudioSearchEntry[] {
  const q = normalizeStudioQuery(query);
  if (!q) return [];
  return entries
    .map((entry, index) => {
      const terms = t(entry.item.termsKey)
        .split(',')
        .map((term) => normalizeStudioQuery(term))
        .filter(Boolean);
      return { entry, index, value: score(q, t(entry.item.labelKey), t(entry.item.hintKey), terms) };
    })
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value || a.index - b.index)
    .slice(0, limit)
    .map((row) => row.entry);
}

/** The recent list after opening `id`: newest first, no repeats, at most `max`. */
export function pushRecentStudioId(recent: readonly string[], id: string, max = 6): string[] {
  return [id, ...recent.filter((item) => item !== id)].slice(0, max);
}

/** The recent ids that still name an entry, as entries, in recent order. */
export function recentStudioEntries(
  entries: readonly StudioSearchEntry[],
  recent: readonly string[],
): StudioSearchEntry[] {
  const byId = new Map(entries.map((entry) => [studioSearchId(entry), entry]));
  return recent.map((id) => byId.get(id)).filter((entry): entry is StudioSearchEntry => entry !== undefined);
}
