import { Navigate, Route, Routes } from 'react-router';
import { createAuthed, ProfilePage } from '@duncit/shell';
import CommunicationsDashboardPage from './pages/dashboard';
import EmailsDashboardPage from './pages/emails-dashboard';
import EmailTemplatesPage from './pages/email-templates-page/EmailTemplatesPage';
import EmailFragmentsPage from './pages/email-fragments-page';
import EmailLogsPage from './pages/email-logs-page';
import MailAutomationPage from './pages/mail-automation';
import EmailWarmupPage from './pages/email-warmup';
import MailPreferencesPage from './pages/mail-preferences-page';
import { AisensyWhatsappPage, OpenwaWhatsappPage, WhatsappLegacyRedirect } from './pages/whatsapp-page';
import SlackSettingsPage from './pages/slack/SlackSettingsPage';
import SlackLogsPage from './pages/slack-logs';
import Msg91LogsPage from './pages/msg91-otp/logs';
import Msg91AnalyticsPage from './pages/msg91-otp/analytics';
import Msg91SettingsPage from './pages/msg91-otp/settings';
import CallsDashboardPage from './pages/calls/dashboard';
import CallLogsPage from './pages/calls/logs';
import VobizAccountPage from './pages/calls/vobiz';
import CallEventsPage from './pages/calls/events';
import CallSettingsPage from './pages/calls/settings';
import { runtime } from './runtime';

const { AppShell, LoginPage, session } = runtime;
const authed = createAuthed({ getToken: session.getToken, wrap: (el) => <AppShell>{el}</AppShell> });

/** Every channel Duncit speaks through — email, WhatsApp, Slack and SMS codes. */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={authed(<CommunicationsDashboardPage />)} />
      <Route path="/profile" element={authed(<ProfilePage />)} />
      <Route path="/emails" element={<Navigate to="/emails/dashboard" replace />} />
      <Route path="/emails/dashboard" element={authed(<EmailsDashboardPage />)} />
      <Route path="/emails/templates" element={authed(<EmailTemplatesPage />)} />
      <Route path="/emails/fragments" element={authed(<EmailFragmentsPage />)} />
      <Route path="/emails/logs" element={authed(<EmailLogsPage />)} />
      <Route path="/emails/mail-preferences" element={authed(<MailPreferencesPage />)} />
      <Route path="/emails/warm-up" element={authed(<EmailWarmupPage />)} />
      {/* Connecting a mailbox only. What it replies with lives in Support. */}
      <Route path="/mail-automation" element={authed(<MailAutomationPage />)} />
      {/* Old links: /whatsapp?selectedtab=<tab> lands on the page that owns the tab. */}
      <Route path="/whatsapp" element={<WhatsappLegacyRedirect />} />
      <Route path="/whatsapp/aisensy" element={authed(<AisensyWhatsappPage />)} />
      <Route path="/whatsapp/openwa" element={authed(<OpenwaWhatsappPage />)} />
      <Route path="/slack" element={authed(<SlackSettingsPage />)} />
      <Route path="/slack/logs" element={authed(<SlackLogsPage />)} />
      <Route path="/msg91-otp" element={<Navigate to="/msg91-otp/logs" replace />} />
      <Route path="/msg91-otp/logs" element={authed(<Msg91LogsPage />)} />
      <Route path="/msg91-otp/analytics" element={authed(<Msg91AnalyticsPage />)} />
      <Route path="/msg91-otp/settings" element={authed(<Msg91SettingsPage />)} />
      <Route path="/calls" element={authed(<CallsDashboardPage />)} />
      <Route path="/calls/logs" element={authed(<CallLogsPage />)} />
      <Route path="/calls/vobiz" element={authed(<VobizAccountPage />)} />
      <Route path="/calls/events" element={authed(<CallEventsPage />)} />
      <Route path="/calls/settings" element={authed(<CallSettingsPage />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
