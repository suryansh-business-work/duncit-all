import type { ReactElement } from 'react';
import GoogleAnalyticsInsightsPage from './insights/GoogleAnalyticsInsightsPage';
import GoogleAnalyticsTagsPage from './GoogleAnalyticsTagsPage';
import { INSIGHTS_PATH, TAGS_PATH } from './paths';

/** Analytics > Google Analytics: what Google says about each website, and the tag each one loads. */
export const GOOGLE_ANALYTICS_ROUTES: ReadonlyArray<{ path: string; element: ReactElement }> = [
  { path: INSIGHTS_PATH, element: <GoogleAnalyticsInsightsPage /> },
  { path: TAGS_PATH, element: <GoogleAnalyticsTagsPage /> },
];
