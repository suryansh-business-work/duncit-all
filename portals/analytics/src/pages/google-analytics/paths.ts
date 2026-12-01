import type { TrackedWebsite } from '@duncit/gql-types';

/** Google Analytics' two pages. The website whose insights are open is in the URL, so a link opens the same one. */
export const INSIGHTS_PATH = '/google-analytics';
export const TAGS_PATH = '/google-analytics/tags';
export const SITE_PARAM = 'site';

export const insightsPath = (site: TrackedWebsite) => `${INSIGHTS_PATH}?${SITE_PARAM}=${site}`;
