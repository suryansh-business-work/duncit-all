import { useCallback, useEffect, useMemo, useState } from 'react';
import { logs } from '@duncit/logs';
import { hiddenVenueFlags, type StudioFlagState } from '@duncit/utils';

import { SetMyVenueOptionDocument } from '@/graphql/venue-features';
import { graphqlRequest } from '@/services/graphql.client';
import { useHiddenVenueOptionsStore } from '@/stores/hidden-venue-options.store';
import { fireAndForget } from '@/utils/fire-and-forget';

/**
 * What the owner switched off, as flags for `studioOptionsFor` and the Studio
 * search. Until it is read — or when it cannot be — nothing is hidden: a page
 * too many is better than one that seems lost. mWeb's useHiddenVenueFlags.
 */
export function useHiddenVenueFlags(roles: readonly string[]): readonly StudioFlagState[] {
  const hidden = useHiddenVenueOptionsStore((s) => s.data);
  const fetch = useHiddenVenueOptionsStore((s) => s.fetch);
  const owner = roles.includes('VENUE_OWNER');
  useEffect(() => {
    if (owner) fireAndForget(fetch());
  }, [owner, fetch]);
  return useMemo(() => hiddenVenueFlags(hidden ?? []), [hidden]);
}

/** The owner's switches, and one write per switch; the answer is what every menu reads next. */
export function useHiddenVenueOptions() {
  const { data: hidden, error, fetch, refetch } = useHiddenVenueOptionsStore();
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    fireAndForget(fetch());
  }, [fetch]);

  /** False when it could not be saved: the switch stays where it was. */
  const setShown = useCallback(async (option_key: string, shown: boolean): Promise<boolean> => {
    setSaving(true);
    try {
      const res = await graphqlRequest(
        SetMyVenueOptionDocument,
        { option_key, shown },
        { auth: true },
      );
      useHiddenVenueOptionsStore.setState({ data: res.setMyVenueOption });
      return true;
    } catch (saveError) {
      logs.mobileApp.warn('venueFeatures', 'save', { error: saveError });
      return false;
    } finally {
      setSaving(false);
    }
  }, []);

  return {
    hidden,
    failed: hidden === undefined && error !== undefined,
    retry: refetch,
    setShown,
    saving,
  };
}
