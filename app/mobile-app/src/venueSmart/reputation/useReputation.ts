import { useCallback, useMemo } from 'react';

import type {
  VenueComplaintStatus,
  VenueReplyStatus,
  VenueSmartReputationDashboardQuery,
  VenueSmartReputationFeedbackQuery,
  VenueSmartReputationGoogleReviewsQuery,
  VenueSmartReputationGoogleStatusQuery,
  VenueSmartReputationRepliesQuery,
  VenueSmartReputationSettingsQuery,
} from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';

import { useVenueSmartLoad } from '../devices/useVenueSmartLoad';
import {
  VenueSmartReputationDashboardDocument,
  VenueSmartReputationFeedbackDocument,
  VenueSmartReputationGoogleReviewsDocument,
  VenueSmartReputationGoogleStatusDocument,
  VenueSmartReputationRepliesDocument,
  VenueSmartReputationSettingsDocument,
} from './queries';

export type ReputationDashboard = VenueSmartReputationDashboardQuery['venueReputationDashboard'];
export type ReputationSettings = VenueSmartReputationSettingsQuery['venueReputationSettings'];
export type GoogleStatus = VenueSmartReputationGoogleStatusQuery['venueGoogleStatus'];
export type GoogleReviewPage = VenueSmartReputationGoogleReviewsQuery['venueGoogleReviews'];
export type GoogleReview = GoogleReviewPage['reviews'][number];
export type ReviewReply = VenueSmartReputationRepliesQuery['venueReviewReplies'][number];
export type FeedbackPage = VenueSmartReputationFeedbackQuery['venueOwnerFeedback'];
export type FeedbackItem = FeedbackPage['items'][number];

const DAY_MS = 24 * 60 * 60 * 1000;
const AUTH = { auth: true } as const;

/** The last `days` days up to now, as the instants the dashboard reads. */
export function periodWindow(days: number, now: number) {
  return { from: new Date(now - days * DAY_MS).toISOString(), to: new Date(now).toISOString() };
}

/** The dashboard over the last `days` days. */
export function useReputationDashboard(venueId: string, days: number) {
  const window = useMemo(() => periodWindow(days, Date.now()), [days]);
  const fetcher = useCallback(
    async () =>
      (
        await graphqlRequest(
          VenueSmartReputationDashboardDocument,
          { venue_id: venueId, ...window },
          AUTH,
        )
      ).venueReputationDashboard,
    [venueId, window],
  );
  return useVenueSmartLoad<ReputationDashboard>(fetcher, 'loadReputationDashboard');
}

/** The venue's reputation settings. */
export function useReputationSettings(venueId: string) {
  const fetcher = useCallback(
    async () =>
      (await graphqlRequest(VenueSmartReputationSettingsDocument, { venue_id: venueId }, AUTH))
        .venueReputationSettings,
    [venueId],
  );
  return useVenueSmartLoad<ReputationSettings>(fetcher, 'loadReputationSettings');
}

/** Where the Google Business Profile link stands. */
export function useGoogleStatus(venueId: string) {
  const fetcher = useCallback(
    async () =>
      (await graphqlRequest(VenueSmartReputationGoogleStatusDocument, { venue_id: venueId }, AUTH))
        .venueGoogleStatus,
    [venueId],
  );
  return useVenueSmartLoad<GoogleStatus>(fetcher, 'loadGoogleStatus');
}

export interface ReviewFilters {
  unansweredOnly: boolean;
  rating: number | null;
}

/** One page of Google reviews; `pageToken` reads the page after it. */
export async function fetchGoogleReviews(
  venueId: string,
  filters: ReviewFilters,
  pageToken: string | null,
): Promise<GoogleReviewPage> {
  const data = await graphqlRequest(
    VenueSmartReputationGoogleReviewsDocument,
    {
      venue_id: venueId,
      page_token: pageToken,
      unanswered_only: filters.unansweredOnly,
      rating: filters.rating,
    },
    AUTH,
  );
  return data.venueGoogleReviews;
}

/** The first page of Google reviews under these filters. */
export function useGoogleReviews(venueId: string, filters: ReviewFilters) {
  const { unansweredOnly, rating } = filters;
  const fetcher = useCallback(
    () => fetchGoogleReviews(venueId, { unansweredOnly, rating }, null),
    [venueId, unansweredOnly, rating],
  );
  return useVenueSmartLoad<GoogleReviewPage>(fetcher, 'loadGoogleReviews');
}

/** The replies in one state of the approval queue. */
export function useReviewReplies(venueId: string, status: VenueReplyStatus) {
  const fetcher = useCallback(
    async () =>
      (
        await graphqlRequest(
          VenueSmartReputationRepliesDocument,
          { venue_id: venueId, status },
          AUTH,
        )
      ).venueReviewReplies,
    [venueId, status],
  );
  return useVenueSmartLoad<ReviewReply[]>(fetcher, 'loadReviewReplies');
}

export interface FeedbackFilters {
  rating: number | null;
  complaint: VenueComplaintStatus | null;
  page: number;
}

/** One page of Duncit feedback under these filters. */
export function useOwnerFeedback(venueId: string, filters: FeedbackFilters) {
  const { rating, complaint, page } = filters;
  const fetcher = useCallback(
    async () =>
      (
        await graphqlRequest(
          VenueSmartReputationFeedbackDocument,
          { venue_id: venueId, rating, complaint, page },
          AUTH,
        )
      ).venueOwnerFeedback,
    [venueId, rating, complaint, page],
  );
  return useVenueSmartLoad<FeedbackPage>(fetcher, 'loadOwnerFeedback');
}
