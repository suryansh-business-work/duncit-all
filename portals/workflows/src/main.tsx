import { flattenCatalogue, WORKFLOWS_BUNDLE } from '@duncit/app-settings';
import { mountWelcomePortal } from '@duncit/shell';
import { appConfig } from './config/app-config';
import { typePolicies } from './graphql/cache';
import { workflowsLog } from './lib/logger';
import DashboardPage from './pages/dashboard/DashboardPage';
import { workflowRoutes } from './routes';

/**
 * The Workflows console, on workflows.duncit.com: workflows that do repeated
 * Duncit work by themselves, drawn on a canvas, run by hand, on a schedule or
 * from an AI client, with approvals, AI decision logs and insights.
 */
mountWelcomePortal({
  appConfig,
  env: import.meta.env,
  logsPortal: workflowsLog,
  routes: workflowRoutes,
  home: <DashboardPage />,
  i18nFallback: flattenCatalogue(WORKFLOWS_BUNDLE),
  typePolicies,
});
