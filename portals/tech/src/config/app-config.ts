import { parseEnvRoles, type AppConfig } from '@duncit/shell';
import { SIMULATOR_NAV } from './simulator-nav';
import { MOBILE_APP_LIST, MOBILE_APPS_PATH, type MobileAppAudience } from '../pages/mobile-apps/apps';

/** Who each mobile application is for, as its sidebar entry says. */
const AUDIENCE_CAPTION: Record<MobileAppAudience, { caption: string; captionKey: string }> = {
  PUBLIC: { caption: 'Public application', captionKey: 'techMobile.audiencePublic' },
  ORGANIZATION: { caption: 'Organization only', captionKey: 'techMobile.audienceOrganization' },
};

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). Reusable configuration only —
 * no dynamic business data. `requiredRoles` is overridable via
 * `VITE_REQUIRED_ROLES` so access control stays dynamic.
 */
export const appConfig = {
  key: 'tech',
  name: 'Tech',
  fullName: 'Duncit Tech',
  tagline: 'Manage platform configuration and environment variables.',
  taglineKey: 'shell.portal.tech.tagline',
  promoTitle: 'Ship with control',
  promoTitleKey: 'shell.portal.tech.promoTitle',
  promoText: 'Environment, feature flags and platform config in one console.',
  promoTextKey: 'shell.portal.tech.promoText',
  portalLabel: 'Tech Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/6804068/pexels-photo-6804068.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['TECH_MANAGER', 'SIMULATOR_USER']),
  tokenKey: 'tech_token',
  colorModeKey: 'tech_color_mode',
  accent: { light: '#94a3b8', main: '#0ea5e9', hover: '#0284c7', active: '#0369a1' },
  // Grouped by the job being done; pages keep the addresses they have always had.
  // Telemetry, Error Boundaries, the GraphQL Monitor, SonarQube, E2E Tests and
  // Stress Testing live in the Tests console (tests.duncit.com).
  // Google Analytics is the Analytics console's, and MSG91 OTP Logs the
  // Communications console's. Their keys stay in Environment Variables.
  nav: [
    { label: 'Environment Variables', labelKey: 'shell.nav.environmentVariables', to: '/', icon: 'settings' },
    {
      // The switches and ceilings that change how every Duncit surface behaves.
      label: 'Platform Controls', labelKey: 'shell.nav.platformControls',
      icon: 'tune',
      children: [
        { label: 'Maintenance', labelKey: 'shell.nav.maintenance', to: '/portal-modes', icon: 'construction' },
        { label: 'Feature Flags', labelKey: 'shell.nav.featureFlags', to: '/feature-flags', icon: 'flag' },
        {
          // Here rather than under Server: a ceiling is a platform-wide
          // policy, and the systems it governs are the portals, the two apps and
          // the websites — not the box any of it happens to run on.
          label: 'Rate Limiting', labelKey: 'shell.nav.rateLimiting',
          icon: 'speed',
          children: [
            // Systems first: which callers exist and what they spend is the thing
            // you have to look at before a limit means anything.
            { label: 'Systems', labelKey: 'shell.nav.systems', to: '/rate-limiting/systems', icon: 'dns' },
            { label: 'Rules', labelKey: 'shell.nav.rules', to: '/rate-limiting/rules', icon: 'rule' },
            { label: 'Blocked', labelKey: 'shell.nav.blocked', to: '/rate-limiting/blocked', icon: 'block' },
            { label: 'Settings', labelKey: 'shell.nav.settings', to: '/rate-limiting/settings', icon: 'tune' },
          ],
        },
        {
          // The token behind every portal table's "GET API" button.
          label: 'Table API', labelKey: 'shell.nav.tableApi',
          icon: 'code',
          children: [
            { label: 'Settings', labelKey: 'shell.nav.settings', to: '/table-api/settings', icon: 'tune' },
          ],
        },
      ],
    },
    {
      // What the platform runs on: the box, the data and the zone that points at them.
      label: 'Infrastructure', labelKey: 'techMobile.navInfrastructure',
      icon: 'dns',
      children: [
        // First: before anyone opens a terminal, the question is what is
        // breaking at runtime right now, and since which deploy.
        { label: 'Runtime Health', labelKey: 'shell.nav.runtimeHealth', to: '/runtime-health', icon: 'insights' },
        { label: 'Search Engine', labelKey: 'shell.nav.searchEngine', to: '/search-engine', icon: 'speed' },
        { label: 'Notetaker', labelKey: 'shell.nav.notetaker', to: '/notetaker', icon: 'hearing' },
        {
          label: 'Server', labelKey: 'shell.nav.server',
          icon: 'dns',
          children: [
            { label: 'Info', labelKey: 'shell.nav.info', to: '/server/info', icon: 'info' },
            { label: 'Docker', labelKey: 'shell.nav.docker', to: '/server/docker', icon: 'docker' },
            { label: 'Terminal', labelKey: 'shell.nav.terminal', to: '/server/terminal', icon: 'terminal' },
          ],
        },
        {
          // Info says which database is live; Backups and Data Clone both move a
          // whole one: one takes a copy of it, the other overwrites staging with
          // production. They belong beside each other rather than filed under
          // Server next to a log viewer and a terminal.
          label: 'Database', labelKey: 'shell.nav.database',
          icon: 'storage',
          children: [
            { label: 'Info', labelKey: 'shell.nav.info', to: '/database/info', icon: 'info' },
            { label: 'Backups', labelKey: 'shell.nav.backups', to: '/database/backups', icon: 'backup' },
            { label: 'PostgreSQL', labelKey: 'shell.nav.postgresql', to: '/database/postgresql', icon: 'storage' },
            { label: 'Data Clone', labelKey: 'shell.nav.dataClone', to: '/database/data-clone', icon: 'warehouse' },
            // Moved to the Uploads console (uploads.duncit.com, /organizer); this
            // entry opens the page that says so and links there.
            { label: 'Media Organizer', labelKey: 'shell.nav.mediaOrganizer', to: '/database/media-organizer', icon: 'image' },
          ],
        },
        {
          // Beside Server and Database: the zone is what points every *.duncit.com
          // host at that server, and a new portal's A record is added here rather
          // than by someone logged in to GoDaddy. The key lives in Environment
          // Variables → GoDaddy like every other credential.
          //
          // Overview leads because the registration is the one thing here that
          // stops working on a DATE rather than because somebody changed it — a
          // perfect zone under a lapsed domain resolves nowhere.
          label: 'Domain', labelKey: 'shell.nav.domain',
          icon: 'language',
          children: [
            { label: 'Overview', labelKey: 'shell.nav.overview', to: '/domain/overview', icon: 'info' },
            { label: 'DNS Records', labelKey: 'shell.nav.dnsRecords', to: '/domain/dns-records', icon: 'dns' },
            { label: 'Staging Sync', labelKey: 'shell.nav.dnsStagingSync', to: '/domain/staging', icon: 'compare' },
            { label: 'Port Mapping', labelKey: 'shell.nav.portMapping', to: '/domain/port-mapping', icon: 'hub' },
          ],
        },
      ],
    },
    {
      // SSL: the certificates every host the zone points here
      // answers HTTPS with. Cloudflare: where the zone moves when DNS leaves
      // GoDaddy, and the nameserver switch that decides which of the two answers.
      // Login verifications: what people answered on the Security Verification
      // screen every console shows after sign-in. Verification requests: those
      // who could not or would not share a location, waiting on a second reviewer.
      label: 'Security', labelKey: 'shell.nav.security',
      icon: 'shield',
      children: [
        { label: 'Authentication', labelKey: 'shell.nav.authentication', to: '/authentication', icon: 'lock' },
        { label: 'SSL', labelKey: 'shell.nav.ssl', to: '/security/ssl', icon: 'lock' },
        { label: 'Cloudflare', labelKey: 'shell.nav.cloudflare', to: '/security/cloudflare', icon: 'dns' },
        {
          label: 'Login verifications', labelKey: 'shell.nav.loginVerifications',
          to: '/security/login-verifications', icon: 'verified-user',
        },
        {
          label: 'Verification requests', labelKey: 'shell.nav.verificationRequests',
          to: '/security/verification-requests', icon: 'host-request',
        },
      ],
    },
    {
      // Queues a PERSON filed and a person has to answer.
      label: 'User Requests', labelKey: 'shell.nav.userRequests',
      icon: 'support',
      children: [
        // Kept apart from Telemetry (the Tests console's): those rows are written
        // by machines, these by people, and the triage is a different job.
        { label: 'Status Reports', labelKey: 'shell.nav.statusReports', to: '/status-reports', icon: 'sos' },
        // Beside Status Reports for the same reason it sits beside Telemetry: both
        // are queues a PERSON filed and a person has to answer. Filed under Database
        // it would read as a maintenance tool, which is exactly the wrong instinct
        // for the one screen here that destroys somebody's account for good.
        { label: 'Account Deletions', labelKey: 'shell.nav.accountDeletions', to: '/account-deletions', icon: 'personRemove' },
      ],
    },
    {
      label: 'Packages', labelKey: 'shell.nav.packages',
      icon: 'inventory',
      children: [
        { label: 'Package Documentation', labelKey: 'shell.nav.packageDocumentation', to: '/package-docs', icon: 'menuBook' },
        // Beside the docs, because both answer a question about the same manifests:
        // what a package exports, and how far behind what it depends on is.
        { label: 'Package Updates', labelKey: 'shell.nav.packageUpdates', to: '/package-updates', icon: 'inventory' },
      ],
    },
    {
      // The applications this repository builds (MOBILE_APP_LIST). One entry each:
      // builds, testing, releases, listing and settings are tabs inside.
      label: 'Mobile Applications', labelKey: 'techMobile.navTitle',
      icon: 'installMobile',
      children: [
        { label: 'Overview', labelKey: 'shell.nav.overview', to: '/mobile-apps', icon: 'dashboard' },
        { label: 'Status', labelKey: 'techMobile.navStatus', to: `${MOBILE_APPS_PATH}/status`, icon: 'speed' },
        ...MOBILE_APP_LIST.map((entry) => ({
          label: entry.label, labelKey: entry.labelKey,
          to: `${MOBILE_APPS_PATH}/${entry.slug}`, icon: entry.icon, featured: true,
          ...AUDIENCE_CAPTION[entry.audience],
        })),
      ],
    },
    SIMULATOR_NAV,
    {
      // The self-hosted speech-to-text service, for every console and app.
      label: 'Speech Intelligence', labelKey: 'speech.nav.title',
      icon: 'hearing',
      children: [
        { label: 'Overview', labelKey: 'speech.nav.overview', to: '/speech', icon: 'dashboard' },
        { label: 'Transcription Studio', labelKey: 'speech.nav.studio', to: '/speech/studio', icon: 'hearing' },
        { label: 'Live Test', labelKey: 'speech.nav.live', to: '/speech/live', icon: 'speed' },
        { label: 'Model Management', labelKey: 'speech.nav.models', to: '/speech/models', icon: 'widgets' },
        { label: 'Job Queue', labelKey: 'speech.nav.jobs', to: '/speech/jobs', icon: 'article' },
        { label: 'Provider Integrations', labelKey: 'speech.nav.integrations', to: '/speech/integrations', icon: 'hub' },
        { label: 'Monitoring', labelKey: 'speech.nav.monitoring', to: '/speech/monitoring', icon: 'timeline' },
        { label: 'Settings', labelKey: 'speech.nav.settings', to: '/speech/settings', icon: 'tune' },
      ],
    },
    {
      // The self-hosted WhatsApp gateway every CRM and MCP WhatsApp tool goes through.
      label: 'OpenWA', labelKey: 'openwa.nav.title',
      icon: 'whatsapp',
      children: [
        { label: 'Dashboard', labelKey: 'openwa.nav.dashboard', to: '/openwa', icon: 'dashboard' },
        { label: 'Chats & history', labelKey: 'openwa.nav.chats', to: '/openwa/chats', icon: 'chat' },
        { label: 'Events', labelKey: 'openwa.nav.events', to: '/openwa/events', icon: 'timeline' },
        { label: 'Coverage', labelKey: 'openwa.nav.coverage', to: '/openwa/coverage', icon: 'rule' },
        { label: 'Run a capability', labelKey: 'openwa.nav.run', to: '/openwa/run', icon: 'code' },
        { label: 'Analytics', labelKey: 'openwa.nav.analytics', to: '/openwa/analytics', icon: 'analytics' },
        { label: 'Audit log', labelKey: 'openwa.nav.audit', to: '/openwa/audit', icon: 'policy' },
        { label: 'Settings', labelKey: 'openwa.nav.settings', to: '/openwa/settings', icon: 'tune' },
      ],
    },
  ],
  modules: [],
} satisfies AppConfig;
