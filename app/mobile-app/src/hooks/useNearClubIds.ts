import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import { SEARCH_DEBOUNCE_MS } from '@duncit/utils';

import { NearClubsDocument } from '@/graphql/search';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { graphqlRequest } from '@/services/graphql.client';

/** Shorter terms are only looked for in the list on screen. */
const MIN_NEAR_CHARS = 3;
const NONE: ReadonlySet<string> = new Set();

/**
 * The clubs the server's search finds for a term: also names spelt another way,
 * or in Hindi, which the list on screen cannot match by itself. It only adds to
 * what the list matches, so typing never waits for it. mWeb twin: useNearClubIds.
 */
export function useNearClubIds(query: string): ReadonlySet<string> {
  const typed = query.trim();
  const search = useDebouncedValue(typed, SEARCH_DEBOUNCE_MS);
  const [found, setFound] = useState({ search: '', ids: NONE });

  useEffect(() => {
    if (search.length < MIN_NEAR_CHARS) return undefined;
    let active = true;
    graphqlRequest(NearClubsDocument, { search })
      .then((data) => {
        if (active) setFound({ search, ids: new Set(data.clubs.map((club) => club.id)) });
      })
      .catch((error: unknown) => logs.mobileApp.warn('clubs', 'search', { error }));
    return () => {
      active = false;
    };
  }, [search]);

  return found.search === typed ? found.ids : NONE;
}
