import { Route } from 'react-router';
import { mountWelcomePortal } from '@duncit/shell';
import { AGENTS_BUNDLE, flattenCatalogue } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { appConfig } from './config/app-config';
import AutomationDashboard from './pages/AutomationDashboard';
import MessagesPage from './pages/MessagesPage';

/**
 * The Agents console, on agents.duncit.com: Duncit's bots and automations.
 * Its first bot is the club WhatsApp automation — its health and every club
 * at `/`, and the message log at `/messages`.
 */
mountWelcomePortal({
  appConfig,
  env: import.meta.env,
  logsPortal: logs.portal.agents,
  i18nFallback: flattenCatalogue(AGENTS_BUNDLE),
  home: <AutomationDashboard />,
  routes: (authed) => <Route path="/messages" element={authed(<MessagesPage />)} />,
});
