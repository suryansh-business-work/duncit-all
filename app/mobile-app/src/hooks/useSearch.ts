import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { activeCategories, groupCategoriesBySuper } from '@duncit/utils';

import {
  SearchCategoriesDocument,
  SearchDiscoveryDocument,
  SearchSuggestionsDocument,
} from '@/graphql/search';
import { graphqlRequest } from '@/services/graphql.client';
import { trackProductEvent } from '@/services/product-analytics';
import { useRefreshRegistration } from '@/components/PullToRefresh';

export type SearchClubResult = ResultOf<
  typeof SearchDiscoveryDocument
>['searchDiscovery']['happening'][number];
export type SearchSuggestion = ResultOf<
  typeof SearchSuggestionsDocument
>['searchSuggestions'][number];
export type SearchCategory = ResultOf<typeof SearchCategoriesDocument>['categories'][number];

const DEBOUNCE_MS = 350;
const MIN_SUGGEST_LEN = 2;

interface DiscoveryState {
  happening: SearchClubResult[];
  moreClubs: SearchClubResult[];
  /** Whether these are the idle screen's browse results. */
  browse: boolean;
}

const EMPTY: DiscoveryState = { happening: [], moreClubs: [], browse: false };

/**
 * Debounced club-centric discovery search. With nothing to search
 * (`active=false`) the server is asked to browse instead: what is on, for the
 * idle screen. Stale responses are dropped by request sequencing (mirrors
 * usePodSearch), and results of the other mode are never shown.
 */
export function useSearchDiscovery(query: string, categoryId: string) {
  const [state, setState] = useState<DiscoveryState>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const seq = useRef(0);

  const trimmed = query.trim();
  const active = trimmed.length > 0 || categoryId.length > 0;

  useEffect(() => {
    const requestId = ++seq.current;
    setLoading(true);
    const timer = setTimeout(() => {
      graphqlRequest(
        SearchDiscoveryDocument,
        {
          input: active
            ? { query: trimmed || undefined, category_id: categoryId || undefined }
            : { browse: true },
        },
        { auth: true },
      )
        .then((data) => {
          if (seq.current !== requestId) return;
          setState({
            happening: data.searchDiscovery.happening,
            moreClubs: data.searchDiscovery.more_clubs,
            browse: !active,
          });
          setLoading(false);
          if (!active) return;
          // The query is redacted by the tracker; a zero here is a search that found nothing.
          trackProductEvent('search_performed', {
            properties: {
              query: trimmed,
              category_id: categoryId || null,
              results:
                data.searchDiscovery.happening.length + data.searchDiscovery.more_clubs.length,
            },
          });
        })
        .catch(() => {
          if (seq.current !== requestId) return;
          setState(EMPTY);
          setLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [trimmed, categoryId, active, reloadKey]);

  const refetch = useCallback(() => setReloadKey((key) => key + 1), []);

  useRefreshRegistration(refetch);

  const shown = state.browse === active ? EMPTY : state;

  return { happening: shown.happening, moreClubs: shown.moreClubs, loading, active, refetch };
}

/** Debounced type-ahead suggestions; empty until at least two characters. */
export function useSearchSuggestions(query: string) {
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const seq = useRef(0);
  const trimmed = query.trim();

  useEffect(() => {
    const requestId = ++seq.current;
    if (trimmed.length < MIN_SUGGEST_LEN) {
      setSuggestions([]);
      return undefined;
    }
    const timer = setTimeout(() => {
      graphqlRequest(SearchSuggestionsDocument, { query: trimmed }, { auth: true })
        .then((data) => {
          if (seq.current === requestId) setSuggestions(data.searchSuggestions);
        })
        .catch(() => {
          if (seq.current === requestId) setSuggestions([]);
        });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [trimmed]);

  return suggestions;
}

interface ClubCategoryRef {
  category_id?: string | null;
  super_category_id?: string | null;
}

/** Categories for the quick-action buttons + club-card labels (fetched once). */
export function useSearchCategories() {
  const [all, setAll] = useState<SearchCategory[]>([]);

  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let alive = true;
    graphqlRequest(SearchCategoriesDocument, {}, { auth: true })
      .then((data) => {
        if (alive) setAll(data.categories);
      })
      .catch(() => {
        if (alive) setAll([]);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  useRefreshRegistration(refetch);

  // Tiles and buttons show only what the admin left active (and under an active
  // parent); `all` stays whole so a club card's label still resolves.
  const active = useMemo(() => activeCategories(all), [all]);

  const categories = useMemo(() => {
    const categoryLevel = active.filter((category) => category.level === 'CATEGORY');
    return categoryLevel.length > 0
      ? categoryLevel
      : active.filter((category) => category.level === 'SUPER');
  }, [active]);

  const groups = useMemo(() => groupCategoriesBySuper(active), [active]);

  const nameById = useMemo(
    () => new Map(all.map((category) => [category.id, category.name])),
    [all],
  );

  const nameOf = useCallback(
    (club: ClubCategoryRef) => {
      const byLeaf = club.category_id ? nameById.get(club.category_id) : undefined;
      const bySuper = club.super_category_id ? nameById.get(club.super_category_id) : undefined;
      return byLeaf ?? bySuper ?? null;
    },
    [nameById],
  );

  return { tree: active, categories, groups, nameOf };
}
