import { useMemo } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { SEARCH_DEBOUNCE_MS } from '@duncit/utils';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';

export const NEAR_CLUBS = gql`
  query NearClubs($search: String!) {
    clubs(filter: { is_active: true, search: $search }) {
      id
    }
  }
`;

/** Shorter terms are only looked for in the list on screen. */
const MIN_NEAR_CHARS = 3;
const NONE: ReadonlySet<string> = new Set();

/**
 * The clubs the server's search finds for a term: also names spelt another way,
 * or in Hindi, which the list on screen cannot match by itself. It only adds to
 * what the list matches, so typing never waits for it. Native twin: useNearClubIds.
 */
export function useNearClubIds(query: string): ReadonlySet<string> {
  const typed = query.trim();
  const search = useDebouncedValue(typed, SEARCH_DEBOUNCE_MS);
  const { data } = useQuery<{ clubs: { id: string }[] }>(NEAR_CLUBS, {
    variables: { search },
    skip: search.length < MIN_NEAR_CHARS || search !== typed,
  });
  return useMemo(() => (data ? new Set(data.clubs.map((club) => club.id)) : NONE), [data]);
}
