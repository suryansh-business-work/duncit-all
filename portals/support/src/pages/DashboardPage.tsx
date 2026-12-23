// The Analytics console's Support page, mounted here as the Support console's
// Dashboard — one implementation, two doors (as Communications mounts its own).
// The Dockerfile copies that console's src for the build, and the deploy filter
// rebuilds this console when it changes. Only the heading and the live queue
// strip are Support's: the layout id is shared, so a layout saved in one
// console is the layout in the other.
import EntityAnalyticsPage from '../../../analytics/src/pages/entity-analytics/EntityAnalyticsPage';
import { SUPPORT_PAGE } from '../../../analytics/src/pages/entity-analytics/pages';
import SupportQueueStrip from './dashboard/SupportQueueStrip';

export const SUPPORT_DASHBOARD_PAGE = {
  ...SUPPORT_PAGE,
  path: '/',
  title: 'support.dashboard.title',
  subtitle: 'support.dashboard.subtitle',
};

/** Dashboard: what is waiting right now, then how the desk did in the period, in charts. */
export default function DashboardPage() {
  return <EntityAnalyticsPage page={SUPPORT_DASHBOARD_PAGE} intro={<SupportQueueStrip />} />;
}
