import { useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import { activeCategories, groupCategoriesBySuper } from '@duncit/utils';
import { makeCategoryMatcher } from '../../utils/category-match';
import { SEARCH_DISCOVERY, SEARCH_CATEGORIES } from './queries';
import { trackProductEvent } from '../../app/productAnalytics';

export interface SearchCategory {
  id: string;
  name: string;
  slug: string;
  icon?: string | null;
  level: string;
  parent_id?: string | null;
  is_active?: boolean | null;
}

/** Discovery results for the active query/category. With nothing to search
 * (`active=false`) the server is asked to browse instead: what is on, for the
 * idle screen. */
export function useSearchDiscovery(query: string, categoryId: string) {
  const active = query.length > 0 || categoryId.length > 0;
  const { data, loading, refetch } = useQuery<any>(SEARCH_DISCOVERY, {
    variables: {
      input: active ? { query: query || undefined, category_id: categoryId || undefined } : { browse: true },
    },
    fetchPolicy: 'cache-and-network',
  });
  const result = data?.searchDiscovery;
  // One search_performed per query answered by the server — not again for the cached answer
  // shown first, nor on a re-render. The tracker redacts the query.
  const reported = useRef('');
  useEffect(() => {
    const key = JSON.stringify([query, categoryId]);
    if (!active || loading || !result || reported.current === key) return;
    reported.current = key;
    trackProductEvent('search_performed', {
      properties: {
        query,
        category_id: categoryId || null,
        results: (result.happening?.length ?? 0) + (result.more_clubs?.length ?? 0),
      },
    });
  }, [active, loading, result, query, categoryId]);
  return {
    happening: useMemo(() => result?.happening ?? [], [result]),
    moreClubs: useMemo(() => result?.more_clubs ?? [], [result]),
    loading,
    active,
    refetch,
  };
}

/** Categories for the quick-action buttons + club-card labels. */
export function useSearchCategories() {
  const { data } = useQuery<any>(SEARCH_CATEGORIES, { fetchPolicy: 'cache-first' });
  const all: SearchCategory[] = useMemo(() => data?.categories ?? [], [data]);

  // Tiles and buttons show only what the admin left active (and under an active
  // parent); `all` stays whole so a club card's label still resolves.
  const active = useMemo(() => activeCategories(all), [all]);

  const buttons = useMemo(() => {
    const categoryLevel = active.filter((c) => c.level === 'CATEGORY');
    return categoryLevel.length > 0 ? categoryLevel : active.filter((c) => c.level === 'SUPER');
  }, [active]);

  const groups = useMemo(() => groupCategoriesBySuper(active), [active]);

  const nameById = useMemo(() => new Map(all.map((c) => [c.id, c.name])), [all]);
  const nameOf = (club: { category_id?: string | null; super_category_id?: string | null }) => {
    if (club.category_id && nameById.has(club.category_id)) return nameById.get(club.category_id) ?? null;
    if (club.super_category_id && nameById.has(club.super_category_id)) {
      return nameById.get(club.super_category_id) ?? null;
    }
    return null;
  };

  const matchesCategory = useMemo(() => makeCategoryMatcher(all), [all]);

  return { all, tree: active, buttons, groups, nameOf, matchesCategory };
}

/** The CATEGORY-level chips that descend from `superId` (all of them when no
 *  super is selected). Walks `parent_id` so a category under the super matches. */
export function scopeCategoryButtons<
  T extends { id: string; parent_id?: string | null },
>(buttons: T[], all: T[], superId?: string | null): T[] {
  if (!superId) return buttons;
  const parentById = new Map(all.map((c) => [c.id, c.parent_id ?? null]));
  const isUnder = (id: string): boolean => {
    let current: string | null | undefined = id;
    let guard = 0;
    while (current && guard++ < 16) {
      if (current === superId) return true;
      current = parentById.get(current) ?? null;
    }
    return false;
  };
  return buttons.filter((c) => isUnder(c.id));
}
