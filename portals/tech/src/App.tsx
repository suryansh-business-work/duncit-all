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
import RateLimitSystemsPage from './pages/rate-limiting/systems';
import RateLimitRulesPage from './pages/rate-limiting/rules';
import RateLimitBlockedPage from './pages/rate-limiting/blocked';
import RateLimitSettingsPage from './pages/rate-limiting/settings';
import AppBuildsPage from './pages/app-builds';
import AppBuildSettingsPage from './pages/app-builds/AppBuildSettingsPage';
import StoreListingPage from './pages/app-builds/store-listing';
import ReleasesPage from './pages/app-builds/releases';
import TableApiSettingsPage from './pages/table-api-settings';
import DomainOverviewPage from './pages/domain/overview';
import DnsRecordsPage from './pages/domain/dns-records';
import DnsStagingPage from './pages/domain/staging';
import PortMappingPage from './pages/domain/port-mapping';
import SslPage from './pages/ssl';
import CloudflarePage from './pages/cloudflare';
import LoginVerificationsPage from './pages/security/login-verifications';
import VerificationRequestsPage from './pages/security/verification-requests';
import GoogleAnalyticsPage from './pages/google-analytics';
import Msg91SettingsPage from './pages/msg91-settings';
// The Communications console's own pages, mounted here as they are — one
// implementation, two doors (rules 34/40). The Dockerfile copies that console's
// src for the build, and the deploy filter rebuilds this console when it changes.
import Msg91LogsPage from '../../communications/src/pages/msg91-otp/logs';
import Msg91AnalyticsPage from '../../communications/src/pages/msg91-otp/analytics';
import StatusReportsPage from './pages/status-reports-page';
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
        {/* The GA4 tag each Duncit website loads, one per website. */}
        <Route path="/google-analytics" element={authed(<GoogleAnalyticsPage />)} />
        {/* MSG91 OTP Logs: the widget's records, read live from MSG91, beside
            the keys that read them — Settings is the MSG91 category of
            Environment Variables on a page of its own. */}
        <Route path="/msg91-otp" element={<Navigate to="/msg91-otp/logs" replace />} />
        <Route path="/msg91-otp/logs" element={authed(<Msg91LogsPage />)} />
        <Route path="/msg91-otp/analytics" element={authed(<Msg91AnalyticsPage />)} />
        <Route path="/msg91-otp/settings" element={authed(<Msg91SettingsPage />)} />
        {/* Rate limiting. Systems is the landing page: which callers exist and
            what they spend is what a limit has to be written against. */}
        <Route path="/rate-limiting" element={<Navigate to="/rate-limiting/systems" replace />} />
        <Route path="/rate-limiting/systems" element={authed(<RateLimitSystemsPage />)} />
        <Route path="/rate-limiting/rules" element={authed(<RateLimitRulesPage />)} />
        <Route path="/rate-limiting/blocked" element={authed(<RateLimitBlockedPage />)} />
        <Route path="/rate-limiting/settings" element={authed(<RateLimitSettingsPage />)} />
        {/* What people reported by hand on status.duncit.com — the breakage the
            probes on that page cannot see. */}
        <Route path="/status-reports" element={authed(<StatusReportsPage />)} />
        <Route path="/account-deletions" element={authed(<AccountDeletionsPage />)} />
        <Route path="/app-builds" element={<Navigate to="/app-builds/android" replace />} />
        {/* Keyed per platform: the two routes render the same component shape, so
            without a key React reconciles in place and the table would keep the
            other platform's rows, prefs and query state. */}
        <Route
          path="/app-builds/android"
          element={authed(<AppBuildsPage key="android" platform="ANDROID" />)}
        />
        <Route
          path="/app-builds/ios"
          element={authed(<AppBuildsPage key="ios" platform="IOS" />)}
        />
        {/* The internal Duncit CRM app (app/crm-app): same table, its own rows, one route per platform. */}
        <Route
          path="/app-builds/crm"
          element={authed(<AppBuildsPage key="crm" platform="ANDROID" app="CRM" />)}
        />
        <Route
          path="/app-builds/crm-ios"
          element={authed(<AppBuildsPage key="crm-ios" platform="IOS" app="CRM" />)}
        />
        <Route path="/app-builds/settings" element={authed(<AppBuildSettingsPage />)} />
        <Route path="/app-builds/store-listing" element={authed(<StoreListingPage />)} />
        {/* What the stores say about every version — read live — with the
            rejections this server recorded, advised on and announced. */}
        <Route path="/app-builds/releases" element={authed(<ReleasesPage />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <NotifyHost />
    </>
  );
}
