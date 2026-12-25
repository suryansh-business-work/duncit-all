import { useMemo } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import type { SearchItem } from '../../types';
import { HERE_PAGE_LIMIT, MIN_SEARCH_CHARS, OTHER_PAGE_LIMIT } from './constants';
import { currentPages, matchPages, otherPages } from './page-match';
import { PORTAL_PAGES } from './portal-pages.generated';
import { groupSections, pageSections, type ResultSection } from './sections';
import type { GlobalSearchAiData, GlobalSearchData, ManifestPage, PageOption, SearchGroup, SearchMode } from './types';
import type { PortalAddress } from './usePortalDirectory';

interface Inputs {
  mode: SearchMode;
  text: string;
  items: SearchItem[];
  /** The caller's own ranking of this console's pages (the Partner app's Studio search). */
  rank?: (items: SearchItem[], query: string) => SearchItem[];
  currentPortal: string | undefined;
  portals: ReadonlyMap<string, PortalAddress>;
  records: GlobalSearchData | null;
  ai: GlobalSearchAiData | null;
  /** The console's own section, shown above everything else in the plain search. */
  extra?: ResultSection | null;
}

/** The pages of this console that fit the text; the opening menu when nothing is typed. */
function hereFor(items: SearchItem[], text: string, rank: Inputs['rank']): PageOption[] {
  const query = text.trim();
  if (rank) return currentPages(rank(items, query)).slice(0, HERE_PAGE_LIMIT * 2);
  const pages = currentPages(items);
  return query ? matchPages(pages, query, HERE_PAGE_LIMIT) : pages.slice(0, HERE_PAGE_LIMIT);
}

/**
 * What the results list shows: pages (this console's, then other consoles') and
 * records in the plain search; the AI's groups alone in the AI mode.
 */
export function useSearchSections({ mode, text, items, rank, currentPortal, portals, records, ai, extra = null }: Inputs): ResultSection[] {
  const { t } = useTranslation();
  const translatePage = useMemo(() => (page: ManifestPage) => (page.labelKey ? t(page.labelKey, { defaultValue: page.label }) : page.label), [t]);
  const others = useMemo(() => otherPages(PORTAL_PAGES, portals, currentPortal ?? '', translatePage), [portals, currentPortal, translatePage]);
  const heading = useMemo(
    () => (group: SearchGroup) => t(`shell.globalSearch.entity.${group.entity_key}`, { defaultValue: group.entity_label }),
    [t]
  );

  return useMemo(() => {
    if (mode === 'ai') return groupSections(ai?.groups ?? [], heading);
    const query = text.trim();
    const here = hereFor(items, query, rank);
    const elsewhere = query.length >= MIN_SEARCH_CHARS ? matchPages(others, query, OTHER_PAGE_LIMIT) : [];
    const pages = pageSections(here, elsewhere, { here: t('shell.globalSearch.pagesHere'), others: t('shell.globalSearch.pagesOther') });
    return [...(extra ? [extra] : []), ...pages, ...groupSections(records?.groups ?? [], heading)];
  }, [mode, text, items, rank, others, records, ai, extra, heading, t]);
}
