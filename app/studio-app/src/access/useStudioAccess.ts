import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';

import { VenueDashboardDocument } from '@/graphql/studio-dashboard';
import { useMe } from '@/hooks/useMe';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore } from '@/stores/me.store';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { StudioVariant } from '@studio/variant/studioVariants';

export type StudioAccess = 'checking' | 'owner' | 'no-access' | 'error';

interface AccessFacts {
  variant: StudioVariant;
  roles: readonly string[] | undefined;
  /** Venues the account owns; null while unknown (and for every other app). */
  venueCount: number | null;
  failed: boolean;
}

/** The gate's answer from what is known so far. */
export function resolveAccess({ variant, roles, venueCount, failed }: AccessFacts): StudioAccess {
  if (!variant.role) return 'owner';
  const holds = !!roles?.includes(variant.role) || (venueCount ?? 0) > 0;
  if (holds) return 'owner';
  if (failed) return 'error';
  const venueUnknown = variant.id === 'venue' && venueCount === null;
  return !roles || venueUnknown ? 'checking' : 'no-access';
}

/** How many venues the account owns — Venue Studio's second way in. Asked only when `enabled`. */
function useVenueCount(token: string | null, enabled: boolean, attempt: number) {
  const [venueCount, setVenueCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  // A new session forgets the last answer — it may be a different account. A
  // recheck in the same session keeps it until the new one lands (no flicker).
  const [session, setSession] = useState(token);
  if (session !== token) {
    setSession(token);
    setVenueCount(null);
    setFailed(false);
  }

  useEffect(() => {
    if (!token || !enabled) return undefined;
    let active = true;
    graphqlRequest(VenueDashboardDocument, undefined, { auth: true })
      .then((data) => {
        if (!active) return;
        setVenueCount(data.myVenues.length);
        setFailed(false);
      })
      .catch((error: unknown) => {
        logs.mobileApp.error('studio-access', 'myVenues', { error });
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt, enabled, token]);

  return { venueCount, failed };
}

/**
 * Whether the signed-in account may use this studio app: it holds the studio's
 * role (Venue Studio also lets in an account that owns a venue); Gig Jobs lets
 * everyone in. Anyone else is told so and offered the way to apply.
 *
 * This is the app's front door only. Every query and mutation is still
 * authorised by the server for the account that asks, exactly as in the
 * member app — hiding screens here grants nothing.
 */
export function useStudioAccess(
  token: string | null,
  variant: StudioVariant,
): { access: StudioAccess; recheck: () => void } {
  const { data: me, error: meError } = useMe();
  const [attempt, setAttempt] = useState(0);
  const { venueCount, failed } = useVenueCount(token, variant.id === 'venue', attempt);

  // A retry asks for both halves again: the account too, when it was that which failed.
  const recheck = useCallback(() => {
    if (useMeStore.getState().error) fireAndForget(useMeStore.getState().refetch());
    setAttempt((n) => n + 1);
  }, []);

  const access = resolveAccess({
    variant,
    roles: me?.me?.roles,
    venueCount,
    failed: failed || !!meError,
  });
  return { access, recheck };
}
