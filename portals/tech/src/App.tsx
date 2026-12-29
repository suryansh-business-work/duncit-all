import { Navigate, Route, Routes } from 'react-router';
import { createAuthed, ProfilePage } from '@duncit/shell';
import { NotifyHost } from '@duncit/dialogs';
import LoginPage from './pages/LoginPage';
import EnvironmentPage from './pages/environment';
import PortalModesPage from './pages/portal-modes';
import FeatureFlagsPage from './pages/feature-flags-page/FeatureFlagsPage';
import AuthenticationPage from './pages/AuthenticationPage';
import PackagesDocsPage from './pages/packages-docs';
import PackageUpdatesPage from './pages/package-updates';
import ServerInfoPage from './pages/server/ServerInfoPage';
import DockerPage from './pages/server/DockerPage';
import TerminalPage from './pages/server/TerminalPage';
import DataClonePage from './pages/data-clone';
import MediaOrganizerMovedPage from './pages/media-organizer';
import AccountDeletionsPage from './pages/account-deletions';
import DbBackupsPage from './pages/database/backups';
import DbInfoPage from './pages/database/info';
import PostgresPage from './pages/database/postgres';
import RateLimitSystemsPage from './pages/rate-limiting/systems';
import RateLimitRulesPage from './pages/rate-limiting/rules';
import RateLimitBlockedPage from './pages/rate-limiting/blocked';
import RateLimitSettingsPage from './pages/rate-limiting/settings';
import MobileAppsPage from './pages/mobile-apps';
import AppWorkspacePage from './pages/mobile-apps/AppWorkspace';
import StoreStatusPage from './pages/mobile-apps/status';
import { appPath } from './pages/mobile-apps/apps';
import MovedTo from './components/MovedTo';
import TableApiSettingsPage from './pages/table-api-settings';
import DomainOverviewPage from './pages/domain/overview';
import DnsRecordsPage from './pages/domain/dns-records';
import DnsStagingPage from './pages/domain/staging';
import PortMappingPage from './pages/domain/port-mapping';
import SslPage from './pages/ssl';
import CloudflarePage from './pages/cloudflare';
import LoginVerificationsPage from './pages/security/login-verifications';
import VerificationRequestsPage from './pages/security/verification-requests';
import GoogleAnalyticsMovedPage from './pages/moved/GoogleAnalyticsMovedPage';
import Msg91MovedPage from './pages/moved/Msg91MovedPage';
import StatusReportsPage from './pages/status-reports-page';
import RuntimeHealthPage from './pages/runtime-health';
import SearchEnginePage from './pages/search-engine';
import SpeechOverviewPage from './pages/speech/OverviewPage';
import SpeechStudioPage from './pages/speech/studio';
import SpeechLivePage from './pages/speech/live';
import SpeechModelsPage from './pages/speech/ModelsPage';
import SpeechJobsPage from './pages/speech/JobsPage';
import SpeechIntegrationsPage from './pages/speech/IntegrationsPage';
import SpeechMonitoringPage from './pages/speech/MonitoringPage';
import SpeechSettingsPage from './pages/speech/speech-settings';
import OpenWaDashboardPage from './pages/openwa/dashboard';
import OpenWaChatsPage from './pages/openwa/chats';
import OpenWaEventsPage from './pages/openwa/events';
import OpenWaCoveragePage from './pages/openwa/capability-coverage';
import OpenWaRunPage from './pages/openwa/run';
import OpenWaAnalyticsPage from './pages/openwa/analytics';
import OpenWaAuditPage from './pages/openwa/audit';
import OpenWaSettingsPage from './pages/openwa/settings';
import { simulatorRoutes } from './pages/app-web-simulator/routes';
import { NotetakerTechPage } from '@duncit/notetaker';
import AppShell from './components/AppShell';
import { getToken } from './lib/session';

const authed = createAuthed({ getToken, wrap: (el) => <AppShell>{el}</AppShell> });

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/profile" element={authed(<ProfilePage />)} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={authed(<EnvironmentPage />)} />
        <Route path="/portal-modes" element={authed(<PortalModesPage />)} />
        <Route path="/feature-flags" element={authed(<FeatureFlagsPage />)} />
        <Route path="/authentication" element={authed(<AuthenticationPage />)} />
        <Route path="/package-docs" element={authed(<PackagesDocsPage />)} />
        {/* What every package.json declares, beside what npm publishes today. */}
        <Route path="/package-updates" element={authed(<PackageUpdatesPage />)} />
        {/* The meeting bot: its worker's health and the settings every console's note taker follows. */}
        <Route path="/notetaker" element={authed(<NotetakerTechPage />)} />
        {/* The old path, kept working for bookmarks. */}
        <Route path="/emails/docs" element={<Navigate to="/package-docs" replace />} />
        {/* Telemetry, Error Boundaries, the GraphQL Monitor, Code Quality → SonarQube,
            E2E Tests and Stress Testing moved to the Tests console (tests.duncit.com),
            at the same paths. No helper here knows another console's address in
            this environment, so their old paths fall through to the catch-all. */}
        {/* Each person's token for every portal table's GET API. */}
        <Route path="/table-api" element={<Navigate to="/table-api/settings" replace />} />
        <Route path="/table-api/settings" element={authed(<TableApiSettingsPage />)} />
        <Route path="/server" element={<Navigate to="/server/info" replace />} />
        <Route path="/server/info" element={authed(<ServerInfoPage />)} />
        <Route path="/server/docker" element={authed(<DockerPage />)} />
        <Route path="/server/terminal" element={authed(<TerminalPage />)} />
        {/* Database. Data Clone moved here from /server; the old path still
            resolves so a bookmark or a pasted link keeps working. */}
        <Route path="/database" element={<Navigate to="/database/info" replace />} />
        <Route path="/database/info" element={authed(<DbInfoPage />)} />
        <Route path="/database/backups" element={authed(<DbBackupsPage />)} />
        <Route path="/database/postgresql" element={authed(<PostgresPage />)} />
        <Route path="/database/data-clone" element={authed(<DataClonePage />)} />
        {/* The Media Organizer moved to the Uploads console; the old address says so and links there. */}
        <Route path="/database/media-organizer" element={authed(<MediaOrganizerMovedPage />)} />
        <Route path="/server/data-clone" element={<Navigate to="/database/data-clone" replace />} />
        {/* The domain at GoDaddy and the zone behind every *.duncit.com host.
            The old /dns paths still resolve, so a bookmark keeps working. */}
        <Route path="/domain" element={<Navigate to="/domain/overview" replace />} />
        <Route path="/domain/overview" element={authed(<DomainOverviewPage />)} />
        <Route path="/domain/dns-records" element={authed(<DnsRecordsPage />)} />
        <Route path="/domain/staging" element={authed(<DnsStagingPage />)} />
        <Route path="/domain/port-mapping" element={authed(<PortMappingPage />)} />
        <Route path="/dns" element={<Navigate to="/domain/overview" replace />} />
        <Route path="/dns/records" element={<Navigate to="/domain/dns-records" replace />} />
        {/* Security: every TLS certificate certbot holds on the VPS (the old
            /ssl path still resolves) and the GoDaddy → Cloudflare zone move. */}
        <Route path="/security" element={<Navigate to="/security/ssl" replace />} />
        <Route path="/security/ssl" element={authed(<SslPage />)} />
        <Route path="/ssl" element={<Navigate to="/security/ssl" replace />} />
        <Route path="/security/cloudflare" element={authed(<CloudflarePage />)} />
        {/* The Security Verification every console asks for after sign-in: what
            people answered, and the requests of those who could not or would not
            share a location. Both are read by Super Admin and Tech Manager only. */}
        <Route path="/security/login-verifications" element={authed(<LoginVerificationsPage />)} />
        <Route path="/security/verification-requests" element={authed(<VerificationRequestsPage />)} />
        {/* Google Analytics moved to the Analytics console, and MSG91 OTP Logs to
            the Communications console; the old addresses say so and link there. */}
        <Route path="/google-analytics" element={authed(<GoogleAnalyticsMovedPage />)} />
        <Route path="/msg91-otp/*" element={authed(<Msg91MovedPage />)} />
        {/* Rate limiting. Systems is the landing page: which callers exist and
            what they spend is what a limit has to be written against. */}
        <Route path="/rate-limiting" element={<Navigate to="/rate-limiting/systems" replace />} />
        <Route path="/rate-limiting/systems" element={authed(<RateLimitSystemsPage />)} />
        <Route path="/rate-limiting/rules" element={authed(<RateLimitRulesPage />)} />
        <Route path="/rate-limiting/blocked" element={authed(<RateLimitBlockedPage />)} />
        <Route path="/rate-limiting/settings" element={authed(<RateLimitSettingsPage />)} />
        {/* What people reported by hand on status.duncit.com — the breakage the
            probes on that page cannot see. */}
        {/* Speech Intelligence: the self-hosted speech-to-text service. */}
        <Route path="/speech" element={authed(<SpeechOverviewPage />)} />
        <Route path="/speech/studio" element={authed(<SpeechStudioPage />)} />
        <Route path="/speech/live" element={authed(<SpeechLivePage />)} />
        <Route path="/speech/models" element={authed(<SpeechModelsPage />)} />
        <Route path="/speech/jobs" element={authed(<SpeechJobsPage />)} />
        <Route path="/speech/integrations" element={authed(<SpeechIntegrationsPage />)} />
        <Route path="/speech/monitoring" element={authed(<SpeechMonitoringPage />)} />
        <Route path="/speech/settings" element={authed(<SpeechSettingsPage />)} />
        {/* OpenWA: the WhatsApp gateway — health, chats, events, coverage, analytics, audit and settings. */}
        <Route path="/openwa" element={authed(<OpenWaDashboardPage />)} />
        <Route path="/openwa/chats" element={authed(<OpenWaChatsPage />)} />
        <Route path="/openwa/events" element={authed(<OpenWaEventsPage />)} />
        <Route path="/openwa/coverage" element={authed(<OpenWaCoveragePage />)} />
        <Route path="/openwa/run" element={authed(<OpenWaRunPage />)} />
        <Route path="/openwa/analytics" element={authed(<OpenWaAnalyticsPage />)} />
        <Route path="/openwa/audit" element={authed(<OpenWaAuditPage />)} />
        <Route path="/openwa/settings" element={authed(<OpenWaSettingsPage />)} />
        <Route path="/status-reports" element={authed(<StatusReportsPage />)} />
        <Route path="/runtime-health" element={authed(<RuntimeHealthPage />)} />
        <Route path="/search-engine" element={authed(<SearchEnginePage />)} />
        <Route path="/account-deletions" element={authed(<AccountDeletionsPage />)} />
        {/* Mobile Applications: the two apps, each a workspace of its own — builds,
            testing, releases, store listing and settings, per platform. */}
        <Route path="/mobile-apps" element={authed(<MobileAppsPage />)} />
        <Route path="/mobile-apps/status" element={authed(<StoreStatusPage />)} />
        <Route path="/mobile-apps/:slug/:tab?/:section?" element={authed(<AppWorkspacePage />)} />
        {/* App Builds' old addresses, kept for bookmarks and the links in mails already sent. */}
        <Route path="/app-builds" element={<MovedTo to={appPath('duncit', 'android', 'builds')} />} />
        <Route path="/app-builds/android" element={<MovedTo to={appPath('duncit', 'android', 'builds')} />} />
        <Route path="/app-builds/ios" element={<MovedTo to={appPath('duncit', 'ios', 'builds')} />} />
        <Route path="/app-builds/crm" element={<MovedTo to={appPath('duncit-crm', 'android', 'builds')} />} />
        <Route path="/app-builds/crm-ios" element={<MovedTo to={appPath('duncit-crm', 'ios', 'builds')} />} />
        <Route path="/app-builds/settings" element={<MovedTo to={appPath('duncit', 'settings', 'general')} />} />
        <Route path="/app-builds/store-listing" element={<MovedTo to={appPath('duncit', 'android', 'store-listing')} />} />
        <Route path="/app-builds/releases" element={<MovedTo to={appPath('duncit', 'ios', 'releases')} />} />
        {/* App Web Simulator: real browsers on real Duncit applications. */}
        {simulatorRoutes(authed)}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <NotifyHost />
    </>
  );
}
