import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router';
import { useTranslation, type SearchItem, type SearchRanker } from '@duncit/shell';
import {
  pushRecentStudioId,
  recentStudioEntries,
  searchStudio,
  studioSearchEntries,
  studioSearchId,
  type PartnerStudioMode,
  type StudioFlagState,
  type StudioSearchEntry,
} from '@duncit/utils';
import { visibleSections } from '../../config/partner-sections';

/** Where the pages opened lately are remembered, per browser. */
export const STUDIO_RECENT_KEY = 'partners_studio_recent';

function readRecent(): string[] {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(STUDIO_RECENT_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    // Blocked or garbled storage: the search simply starts with no recent pages.
    return [];
  }
}

function writeRecent(ids: readonly string[]) {
  try {
    globalThis.localStorage?.setItem(STUDIO_RECENT_KEY, JSON.stringify(ids));
  } catch {
    // Remembering recent pages is a convenience; the search works without it.
  }
}

/** One empty list, so a caller passing no flags keeps the index memoised. */
const NO_FLAGS: readonly StudioFlagState[] = [];

const studioKey = (entry: StudioSearchEntry) => `studioMenu.studio.${entry.mode ?? 'shared'}`;

export interface StudioSearch {
  searchItems: SearchItem[];
  rankSearch: SearchRanker;
}

/**
 * The header search over every studio the partner holds, ranked by the shared
 * Studio search so it lists the same results in the same order as mWeb and the
 * app. Each result names its studio; opening it opens that studio (the route
 * names it). With nothing typed it lists the pages opened lately.
 */
export function useStudioSearch(
  roles: readonly string[] | null | undefined,
  products: boolean,
  autoPods: boolean,
  current: PartnerStudioMode | null,
  flags: readonly StudioFlagState[] = NO_FLAGS,
): StudioSearch {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const modes = useMemo(() => visibleSections(roles, products).map((section) => section.mode), [roles, products]);
  const entries = useMemo(
    () => studioSearchEntries(modes, roles ?? [], { autoPods, current, flags }),
    [modes, roles, autoPods, current, flags],
  );
  const [recent, setRecent] = useState(readRecent);

  // A page opened (from the search, the sidebar or a link) joins the recent list.
  useEffect(() => {
    const opened = entries.find((entry) => entry.item.portal === `${pathname}${search}`) ??
      entries.find((entry) => entry.item.portal === pathname);
    if (!opened) return;
    setRecent((before) => {
      const next = pushRecentStudioId(before, studioSearchId(opened));
      writeRecent(next);
      return next;
    });
  }, [entries, pathname, search]);

  const searchItems = useMemo<SearchItem[]>(
    () =>
      entries.map((entry) => ({
        label: entry.item.labelKey,
        labelKey: entry.item.labelKey,
        to: entry.item.portal,
        section: studioKey(entry),
        sectionKey: studioKey(entry),
      })),
    [entries],
  );

  const rankSearch = useCallback<SearchRanker>(
    (items, query) => {
      const byPage = new Map(items.map((item) => [item.to, item]));
      const ranked = query.trim() ? searchStudio(entries, query, t) : recentStudioEntries(entries, recent);
      return ranked.map((entry) => byPage.get(entry.item.portal)).filter((item): item is SearchItem => item !== undefined);
    },
    [entries, recent, t],
  );

  return { searchItems, rankSearch };
}
