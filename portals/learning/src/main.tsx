import { mountWelcomePortal } from '@duncit/shell';
import { logs } from '@duncit/logs';
import { appConfig } from './config/app-config';
import { LEARNING_FALLBACK } from './i18n';
import { learningRoutes } from './routes';
import LearningDashboardPage from './pages/dashboard/LearningDashboardPage';

/**
 * The Learning console, on learning.duncit.com: the staff training videos of
 * every console a person works in. The dashboard lists those consoles; each
 * opens its playlists in the shared Learning player.
 *
 * `learning.*` and the player's `mweb.tutorials.*` are compiled into this build
 * so the console reads offline and before the Localization API answers.
 */
mountWelcomePortal({
  appConfig,
  env: import.meta.env,
  logsPortal: logs.portal.learning,
  routes: learningRoutes,
  home: <LearningDashboardPage />,
  i18nFallback: LEARNING_FALLBACK,
});
