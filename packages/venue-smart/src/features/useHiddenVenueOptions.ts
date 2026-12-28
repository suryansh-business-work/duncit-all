import { useCallback, useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { hiddenVenueFlags, type StudioFlagState } from '@duncit/utils';
import { MY_HIDDEN_VENUE_OPTIONS, SET_MY_VENUE_OPTION } from './features.documents';

const NONE: readonly string[] = [];

/**
 * What the owner switched off, as flags for `studioOptionsFor` and the Studio
 * search. Until it is read — or when it cannot be — nothing is hidden: a page
 * too many is better than one that seems lost.
 */
export function useHiddenVenueFlags(roles: readonly string[] | null | undefined): readonly StudioFlagState[] {
  const { data } = useQuery(MY_HIDDEN_VENUE_OPTIONS, { skip: !roles?.includes('VENUE_OWNER') });
  const hidden = data?.myHiddenVenueOptions ?? NONE;
  return useMemo(() => hiddenVenueFlags(hidden), [hidden]);
}

/** The owner's switches, and one write per switch. The answer replaces the cached list, so every menu follows at once. */
export function useHiddenVenueOptions() {
  const { data, error, refetch } = useQuery(MY_HIDDEN_VENUE_OPTIONS);
  const [save, saving] = useMutation(SET_MY_VENUE_OPTION, {
    update: (cache, { data: saved }) => {
      if (saved) cache.writeQuery({ query: MY_HIDDEN_VENUE_OPTIONS, data: { myHiddenVenueOptions: saved.setMyVenueOption } });
    },
  });
  const setShown = useCallback((option_key: string, shown: boolean) => save({ variables: { option_key, shown } }), [save]);
  return { hidden: data?.myHiddenVenueOptions, error: data ? undefined : error, refetch, setShown, saving: saving.loading };
}
