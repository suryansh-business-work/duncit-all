import { lazy } from 'react';
import { Route } from 'react-router';
import { VENUE_FEEDBACK_HISTORY_PATH, VENUE_FEEDBACK_ROUTE, VENUE_REVIEW_ROUTE } from '../../pages/venue-feedback/paths';
import { withAuth } from './routeGuards';

// Their own chunks, like every page in lazyPages.
const VenueReviewLandingPage = lazy(() => import('../../pages/venue-feedback/VenueReviewLandingPage'));
const VenueFeedbackPage = lazy(() => import('../../pages/venue-feedback/VenueFeedbackPage'));
const VenueFeedbackHistoryPage = lazy(() => import('../../pages/venue-feedback/VenueFeedbackHistoryPage'));

/**
 * Reviews & ratings, the guest's side. The review QR's page is public: whoever
 * scans it may have no account, and it still offers both choices. The form and
 * the history are signed in, so a signed-out tap on "Give Duncit feedback"
 * parks the form in `?redirect` and opens it straight after sign-in.
 */
export function venueFeedbackRoutes() {
  return (
    <>
      <Route path={VENUE_REVIEW_ROUTE} element={<VenueReviewLandingPage />} />
      <Route path={VENUE_FEEDBACK_ROUTE} element={withAuth(<VenueFeedbackPage />)} />
      <Route path={VENUE_FEEDBACK_HISTORY_PATH} element={withAuth(<VenueFeedbackHistoryPage />)} />
    </>
  );
}
