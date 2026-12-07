import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';

import { VenueDashboardDocument } from '@/graphql/studio-dashboard';
import { useMe } from '@/hooks/useMe';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore } from '@/stores/me.store';
import { fireAndForget } from '@/utils/fire-and-forget';

/** The partner role a venue owner holds — the Partner app's SectionGate role. */
export const VENUE_OWNER_ROLE = 'VENUE_OWNER';

export type VenueOwnerAccess = 'checking' | 'owner' | 'no-venue' | 'error';

/**
 * Whether the signed-in account may use Venue Studio: it owns at least one
 * venue (the server scopes `myVenues` to the caller) or already holds the
 * venue-owner role. Anyone else is told so and offered the venue application.
 *
 * This is the app's front door only. Every venue query and mutation is still
 * authorised by the server for the account that asks, exactly as in the
 * member app — hiding screens here grants nothing.
 */
export function useVenueOwnerAccess(token: string | null): {
  access: VenueOwnerAccess;
  recheck: () => void;
} {
  const { data: me, error: meError } = useMe();
  const [venueCount, setVenueCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // A new session forgets the last answer — it may be a different account. A
  // recheck in the same session keeps it until the new one lands (no flicker).
  const [session, setSession] = useState(token);
  if (session !== token) {
    setSession(token);
    setVenueCount(null);
    setFailed(false);
  }

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    graphqlRequest(VenueDashboardDocument, undefined, { auth: true })
      .then((data) => {
        if (!active) return;
        setVenueCount(data.myVenues.length);
        setFailed(false);
      })
      .catch((error: unknown) => {
        logs.mobileApp.error('venue-owner-access', 'myVenues', { error });
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt, token]);

  // A retry asks for both halves again: the account too, when it was that which failed.
  const recheck = useCallback(() => {
    if (useMeStore.getState().error) fireAndForget(useMeStore.getState().refetch());
    setAttempt((n) => n + 1);
  }, []);
  const roles = me?.me?.roles;
  const isOwner = (venueCount ?? 0) > 0 || !!roles?.includes(VENUE_OWNER_ROLE);

  let access: VenueOwnerAccess;
  if (isOwner) access = 'owner';
  else if (failed || meError) access = 'error';
  else if (venueCount === null || !roles) access = 'checking';
  else access = 'no-venue';

  return { access, recheck };
}
