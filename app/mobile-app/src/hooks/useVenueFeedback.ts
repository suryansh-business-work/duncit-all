import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';

import { useRefreshRegistration } from '@/components/PullToRefresh';
import type {
  VenueDuncitRatingCardQuery,
  VenueFeedbackFormQuery,
  VenueFeedbackHistoryQuery,
  VenueReviewLandingScreenQuery,
} from '@/generated/graphql/graphql';
import {
  VenueDuncitRatingCardDocument,
  VenueFeedbackFormDocument,
  VenueFeedbackHistoryDocument,
  VenueReviewLandingScreenDocument,
} from '@/graphql/venue-feedback';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

export type VenueReviewLanding = VenueReviewLandingScreenQuery['venueReviewLanding'];
export type MyVenueFeedback = VenueFeedbackFormQuery['myVenueFeedback'];
export type VenueFeedbackHistoryRow = VenueFeedbackHistoryQuery['myVenueFeedbackHistory'][number];
export type VenueDuncitRating = VenueDuncitRatingCardQuery['venueDuncitRating'];

const LOG_SCOPE = 'venueFeedback';

/**
 * What a scanned review link shows. Asked once per link: the server counts
 * the scan. Null with `loading` false is a link that does not work (any more).
 */
export function useVenueReviewLanding(venueId: string, src?: string, ref?: string) {
  const [landing, setLanding] = useState<VenueReviewLanding | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    fireAndForget(
      graphqlRequest(VenueReviewLandingScreenDocument, {
        venueId,
        src: src ?? null,
        ref: ref ?? null,
      })
        .then((data) => {
          if (active) setLanding(data.venueReviewLanding);
        })
        .catch((error: unknown) => logs.mobileApp.warn(LOG_SCOPE, 'landing', { error, venueId }))
        .finally(() => {
          if (active) setLoading(false);
        }),
    );
    return () => {
      active = false;
    };
  }, [venueId, src, ref]);
  return { landing, loading };
}

/**
 * A signed-in read with pull-to-refresh — the shape both member reads share.
 * Null data once loading is over means the read failed (logged).
 */
function useMemberRead<T>(read: () => Promise<T>, event: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      setData(await read());
    } catch (error) {
      logs.mobileApp.warn(LOG_SCOPE, event, { error });
    } finally {
      setLoading(false);
    }
  }, [read, event]);
  useEffect(() => {
    fireAndForget(load());
  }, [load]);
  useRefreshRegistration(load);
  return { data, loading, reload: load };
}

/** The visits the signed-in guest may rate at this venue, and what they already said. */
export function useMyVenueFeedback(venueId: string) {
  const read = useCallback(
    async () =>
      (await graphqlRequest(VenueFeedbackFormDocument, { venueId }, { auth: true }))
        .myVenueFeedback,
    [venueId],
  );
  return useMemberRead(read, 'form');
}

const readHistory = async () =>
  (await graphqlRequest(VenueFeedbackHistoryDocument, undefined, { auth: true }))
    .myVenueFeedbackHistory;

/** Every venue feedback the signed-in guest gave, newest first. */
export function useVenueFeedbackHistory() {
  return useMemberRead(readHistory, 'history');
}

/**
 * The venue's Duncit rating (Duncit feedback and food-order ratings; never
 * Google's), or null while it loads or when it cannot be read — a nicety that
 * is never in the way of the venue page.
 */
export function useVenueDuncitRating(venueId: string): VenueDuncitRating | null {
  const [rating, setRating] = useState<VenueDuncitRating | null>(null);
  useEffect(() => {
    let active = true;
    fireAndForget(
      graphqlRequest(VenueDuncitRatingCardDocument, { venueId })
        .then((data) => {
          if (active) setRating(data.venueDuncitRating);
        })
        .catch((error: unknown) => logs.mobileApp.warn(LOG_SCOPE, 'rating', { error, venueId })),
    );
    return () => {
      active = false;
    };
  }, [venueId]);
  return rating;
}
