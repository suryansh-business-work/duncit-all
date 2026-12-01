import type { AnalyticsPageSpec } from '../../entity-analytics/pages';
import { INSIGHTS_PATH } from '../paths';

/** One website's traffic as Google counts it — a regular Analytics dashboard, narrowed to a website. */
export const GOOGLE_ANALYTICS_PAGE: AnalyticsPageSpec = {
  path: INSIGHTS_PATH,
  entity: 'GOOGLE_ANALYTICS',
  title: 'analytics.page.googleAnalytics.title',
  subtitle: 'analytics.page.googleAnalytics.subtitle',
  note: 'analytics.page.googleAnalytics.note',
  dashboardId: 'analytics.googleAnalytics',
};
