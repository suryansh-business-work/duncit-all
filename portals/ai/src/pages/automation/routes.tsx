import type { JSX } from 'react';
import { Route } from 'react-router';
import { EmailBuilderPage, EmailFlowsPage } from './EmailAutomation';
import WhatsappMovedPage from './WhatsappMovedPage';

/**
 * Automation: email flows are built here; WhatsApp bots moved to the Agents
 * portal, and their old addresses send people there.
 */
export const automationRoutes = (authed: (element: JSX.Element) => JSX.Element) => (
  <>
    <Route path="/automation/email" element={authed(<EmailFlowsPage />)} />
    <Route path="/automation/email/:flowId" element={authed(<EmailBuilderPage />)} />
    <Route path="/automation/whatsapp" element={authed(<WhatsappMovedPage />)} />
    <Route path="/automation/whatsapp/:flowId" element={authed(<WhatsappMovedPage />)} />
  </>
);
