import { Route } from 'react-router';
import { mountWelcomePortal } from '@duncit/shell';
import { logs } from '@duncit/logs';
import { appConfig } from './config/app-config';
import { agentsFallback } from './i18n';
import AutomationDashboard from './pages/AutomationDashboard';
import MessagesPage from './pages/MessagesPage';
import WhatsappBotBuilderPage from './pages/whatsapp-bots/WhatsappBotBuilderPage';
import WhatsappSectionPage from './pages/whatsapp-bots/WhatsappSectionPage';

/**
 * The Agents console, on agents.duncit.com: Duncit's bots and automations.
 * The club WhatsApp automation — its health and every club at `/`, and the
 * message log at `/messages` — and the WhatsApp bots per provider at
 * `/whatsapp/:provider` (AiSensy, OpenWA), each bot's builder below it.
 */
mountWelcomePortal({
  appConfig,
  env: import.meta.env,
  logsPortal: logs.portal.agents,
  i18nFallback: agentsFallback(),
  home: <AutomationDashboard />,
  routes: (authed) => (
    <>
      <Route path="/messages" element={authed(<MessagesPage />)} />
      <Route path="/whatsapp/:provider" element={authed(<WhatsappSectionPage />)} />
      <Route path="/whatsapp/:provider/bots/:flowId" element={authed(<WhatsappBotBuilderPage />)} />
    </>
  ),
});
