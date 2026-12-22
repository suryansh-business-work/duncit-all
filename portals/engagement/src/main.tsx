import { mountWelcomePortal } from '@duncit/shell';
import { ENGAGEMENT_BUNDLE, flattenCatalogue } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { appConfig } from './config/app-config';
import { engagementRoutes } from './routes';
import EngagementDashboardPage from './pages/dashboard/EngagementDashboardPage';

/**
 * The Engagement console, on engagement.duncit.com: every onboarded host,
 * venue, club admin and Partner Brand with their pods, sales, clickstream and
 * issues, so the desk can call the quiet ones and send lists to Marketing.
 *
 * `engagement.*` is compiled into this build so the console reads offline and
 * before the Localization API answers.
 */
mountWelcomePortal({
  appConfig,
  env: import.meta.env,
  logsPortal: logs.portal.engagement,
  routes: engagementRoutes,
  home: <EngagementDashboardPage />,
  i18nFallback: flattenCatalogue(ENGAGEMENT_BUNDLE),
});
