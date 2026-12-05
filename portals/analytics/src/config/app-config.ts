import { parseEnvRoles, type AppConfig } from '@duncit/shell';

/**
 * Per-app configuration. Single source of truth for the shared shell
 * (layout, login gating, theme accent, nav). `requiredRoles` is overridable
 * via `VITE_REQUIRED_ROLES` so access control stays dynamic.
 */
export const appConfig = {
  key: 'analytics',
  name: 'Analytics',
  fullName: 'Duncit Analytics',
  tagline: 'Every number Duncit runs on, in one place.',
  taglineKey: 'shell.portal.analytics.tagline',
  promoTitle: 'Every number, one console',
  promoTitleKey: 'shell.portal.analytics.promoTitle',
  promoText: 'Bookings, revenue and growth across Duncit, read from one place.',
  promoTextKey: 'shell.portal.analytics.promoText',
  portalLabel: 'Analytics Portal',
  loginImage:
    import.meta.env.VITE_LOGIN_IMAGE ||
    'https://images.pexels.com/photos/590022/pexels-photo-590022.jpeg',
  requiredRoles: parseEnvRoles(import.meta.env.VITE_REQUIRED_ROLES, ['ANALYTICS_MANAGER']),
  tokenKey: 'analytics_token',
  colorModeKey: 'analytics_color_mode',
  accent: { light: '#f0abfc', main: '#c026d3', hover: '#a21caf', active: '#86198f' },
  // One dashboard per subject — `/` opens the first of them. The dashboards only
  // READ; the work itself (refunds, test runs, credentials) stays in the console
  // their "more details" links open. Google Analytics' website tags are the
  // exception: they decide where the numbers beside them come from.
  nav: [
    {
      label: 'Business', labelKey: 'shell.nav.business',
      icon: 'insights',
      children: [
        { label: 'Users', labelKey: 'shell.nav.users', to: '/users', icon: 'people' },
        { label: 'Pods', labelKey: 'shell.nav.pods', to: '/pods', icon: 'calendar' },
        { label: 'Clubs', labelKey: 'shell.nav.clubs', to: '/clubs', icon: 'groups' },
        { label: 'Club Admins', labelKey: 'shell.nav.clubAdmins', to: '/club-admins', icon: 'verified-user' },
        { label: 'Hosts', labelKey: 'shell.nav.hosts', to: '/hosts', icon: 'host-request' },
        { label: 'Venues', labelKey: 'shell.nav.venues', to: '/venues', icon: 'location' },
        { label: 'Coins & Rewards', labelKey: 'shell.nav.coinsRewards', to: '/rewards', icon: 'wallet' },
        { label: 'Pod Shop', labelKey: 'shell.nav.shop', to: '/shop', icon: 'storefront' },
        { label: 'Pet Store', labelKey: 'shell.nav.petStore', to: '/pet-store', icon: 'storefront' },
        { label: 'Venue Services', labelKey: 'analytics.nav.venueServices', to: '/venue-services', icon: 'handshake' },
        { label: 'Offers & Gift Cards', labelKey: 'analytics.nav.incentives', to: '/incentives', icon: 'percent' },
        { label: 'Challenges', labelKey: 'analytics.nav.challenges', to: '/challenges', icon: 'challenge' },
        { label: 'Gig Jobs', labelKey: 'analytics.nav.gigJobs', to: '/gig-jobs', icon: 'work' },
        { label: 'Ads', labelKey: 'analytics.nav.ads', to: '/advertising', icon: 'campaign' },
      ],
    },
    {
      // How partners are found in the CRM, contacted, and brought on board.
      label: 'Sales', labelKey: 'analytics.nav.sales',
      icon: 'sales',
      children: [
        { label: 'CRM Leads', labelKey: 'analytics.nav.crmLeads', to: '/sales/leads', icon: 'sales' },
        { label: 'Calls & Outreach', labelKey: 'analytics.nav.crmOutreach', to: '/sales/outreach', icon: 'phone' },
        { label: 'Onboarding', labelKey: 'analytics.nav.onboarding', to: '/sales/onboarding', icon: 'host-request' },
      ],
    },
    {
      label: 'Finance', labelKey: 'shell.nav.finance',
      icon: 'payments',
      children: [
        { label: 'Revenue & Finance', labelKey: 'shell.nav.revenueFinance', to: '/revenue', icon: 'revenue' },
        { label: 'Payouts', labelKey: 'analytics.nav.payouts', to: '/finance/payouts', icon: 'payments' },
        { label: 'Expenses', labelKey: 'analytics.nav.expenses', to: '/finance/expenses', icon: 'receipt' },
        { label: 'Payment Health', labelKey: 'analytics.nav.paymentHealth', to: '/finance/payment-health', icon: 'shield' },
      ],
    },
    {
      // How the app itself is used — screens, presses, sessions, funnels — from its own events.
      label: 'Product', labelKey: 'shell.nav.product',
      icon: 'analytics',
      children: [
        { label: 'Overview', labelKey: 'shell.nav.productOverview', to: '/product/overview', icon: 'dashboard' },
        { label: 'Screens', labelKey: 'shell.nav.productScreens', to: '/product/screens', icon: 'widgets' },
        { label: 'Clickstream', labelKey: 'shell.nav.productClickstream', to: '/product/clickstream', icon: 'insights' },
        { label: 'Funnels', labelKey: 'shell.nav.productFunnels', to: '/product/funnels', icon: 'compare' },
        { label: 'Retention', labelKey: 'shell.nav.productRetention', to: '/product/retention', icon: 'callback' },
        { label: 'Sessions', labelKey: 'shell.nav.productSessions', to: '/product/sessions', icon: 'timeline' },
        { label: 'Time Spent', labelKey: 'shell.nav.productTimeSpent', to: '/product/time-spent', icon: 'speed' },
        { label: 'User Analytics', labelKey: 'shell.nav.productUsers', to: '/product/users', icon: 'user-search' },
        { label: 'Events Explorer', labelKey: 'shell.nav.productEvents', to: '/product/events', icon: 'article' },
      ],
    },
    {
      // How people move through every app, tap by tap: activity, heatmaps, replays, intelligence,
      // and the data, configuration and jobs behind it. Eight pages; each page's tabs live in the URL.
      label: 'Clickstream & Behaviour', labelKey: 'analytics.clickstream.nav.group',
      icon: 'insights',
      children: [
        { label: 'Overview', labelKey: 'analytics.clickstream.nav.overview', to: '/clickstream/overview', icon: 'dashboard' },
        { label: 'Activity Explorer', labelKey: 'analytics.clickstream.nav.activity', to: '/clickstream/activity', icon: 'timeline' },
        { label: 'Heatmaps', labelKey: 'analytics.clickstream.nav.heatmaps', to: '/clickstream/heatmaps', icon: 'widgets' },
        { label: 'Sessions & Recordings', labelKey: 'analytics.clickstream.nav.sessions', to: '/clickstream/sessions', icon: 'movie' },
        { label: 'Funnels & Intelligence', labelKey: 'analytics.clickstream.nav.intelligence', to: '/clickstream/intelligence', icon: 'compare' },
        { label: 'Data Management', labelKey: 'analytics.clickstream.nav.data', to: '/clickstream/data', icon: 'storage' },
        { label: 'Configuration', labelKey: 'analytics.clickstream.nav.configuration', to: '/clickstream/configuration', icon: 'settings' },
        { label: 'Scheduler & Audit', labelKey: 'analytics.clickstream.nav.scheduler', to: '/clickstream/scheduler', icon: 'backup' },
      ],
    },
    {
      // What the app stores say: installs, ratings, crashes — Google Play and App Store, synced daily.
      // One page; its Overview / Google Play / App Store tabs live in the URL.
      label: 'App Insights', labelKey: 'shell.nav.appInsights',
      icon: 'installMobile',
      children: [
        { label: 'Store Dashboard', labelKey: 'shell.nav.appInsightsDashboard', to: '/app-insights', icon: 'dashboard' },
      ],
    },
    {
      // Official store downloads (Google Play, App Store) beside what Duncit observes: first opens,
      // registrations, verified phones — never added together. Synced every six hours.
      label: 'App Downloads', labelKey: 'analytics.appDownloads.nav.group',
      icon: 'installMobile',
      children: [
        { label: 'Downloads Dashboard', labelKey: 'analytics.appDownloads.nav.dashboard', to: '/app-downloads', icon: 'dashboard' },
      ],
    },
    {
      // What Google says about each Duncit website's visitors, and the GA4 tag each website loads.
      label: 'Google Analytics', labelKey: 'shell.nav.googleAnalytics',
      icon: 'analytics',
      children: [
        { label: 'Insights', labelKey: 'analytics.googleAnalytics.navInsights', to: '/google-analytics', icon: 'insights' },
        { label: 'Website tags', labelKey: 'analytics.googleAnalytics.tagsTitle', to: '/google-analytics/tags', icon: 'language' },
      ],
    },
    {
      label: 'Growth', labelKey: 'shell.nav.growth',
      icon: 'timeline',
      children: [
        { label: 'Funnel & Retention', labelKey: 'shell.nav.funnelRetention', to: '/growth/funnel', icon: 'northstar' },
        { label: 'Marketing', labelKey: 'shell.nav.marketing', to: '/growth/marketing', icon: 'marketing' },
        { label: 'Contacts', labelKey: 'shell.nav.contacts', to: '/growth/contacts', icon: 'contacts' },
        { label: 'Communications', labelKey: 'shell.nav.communications', to: '/growth/communications', icon: 'campaign' },
        { label: 'Email Validations', labelKey: 'shell.nav.emailValidations', to: '/growth/email-validations', icon: 'markEmailRead' },
        { label: 'Campaigns', labelKey: 'analytics.nav.campaigns', to: '/growth/campaigns', icon: 'campaign' },
        { label: 'Social Media', labelKey: 'analytics.nav.social', to: '/growth/social', icon: 'forum' },
        { label: 'Content Studio', labelKey: 'analytics.nav.contentStudio', to: '/growth/content-studio', icon: 'movie' },
        { label: 'Website Forms', labelKey: 'analytics.nav.websiteForms', to: '/growth/website-forms', icon: 'contactMail' },
      ],
    },
    {
      label: 'Support', labelKey: 'shell.nav.support',
      icon: 'support',
      children: [
        { label: 'Support Desk', labelKey: 'shell.nav.supportDesk', to: '/support/desk', icon: 'ticket' },
        { label: 'Legal', labelKey: 'shell.nav.legal', to: '/support/legal', icon: 'document' },
        { label: 'Learnings', labelKey: 'analytics.nav.learnings', to: '/support/learnings', icon: 'menuBook' },
        { label: 'Trust & Safety', labelKey: 'analytics.nav.trustSafety', to: '/support/trust-safety', icon: 'shield' },
      ],
    },
    {
      label: 'Team', labelKey: 'analytics.nav.team',
      icon: 'groups',
      children: [
        { label: 'People', labelKey: 'analytics.nav.hr', to: '/team/hr', icon: 'people' },
        { label: 'Employee Targets', labelKey: 'analytics.nav.staffTargets', to: '/team/targets', icon: 'flag' },
      ],
    },
    {
      label: 'AI', labelKey: 'shell.nav.ai',
      icon: 'ai',
      children: [
        { label: 'AI Usage', labelKey: 'shell.nav.aiUsage', to: '/tech/ai-usage', icon: 'ai' },
        { label: 'Usage Limits', labelKey: 'analytics.nav.aiLimits', to: '/ai/limits', icon: 'speed' },
        { label: 'Ask Duncit', labelKey: 'analytics.nav.askDuncit', to: '/ai/ask-duncit', icon: 'chat' },
        { label: 'MCP', labelKey: 'analytics.nav.mcpUsage', to: '/ai/mcp', icon: 'hub' },
        { label: 'Duncit Intel', labelKey: 'analytics.nav.intel', to: '/ai/intel', icon: 'storage' },
        { label: 'Speech Intelligence', labelKey: 'analytics.nav.speech', to: '/ai/speech', icon: 'hearing' },
      ],
    },
    {
      label: 'Tech', labelKey: 'shell.nav.tech',
      icon: 'dns',
      children: [
        { label: 'Database', labelKey: 'shell.nav.database', to: '/tech/database', icon: 'storage' },
        { label: 'Environment Variables', labelKey: 'shell.nav.environmentVariables', to: '/tech/env-keys', icon: 'settings' },
        { label: 'API Performance', labelKey: 'shell.nav.apiPerformance', to: '/tech/api', icon: 'hub' },
        { label: 'Server', labelKey: 'shell.nav.server', to: '/tech/server', icon: 'dns' },
        { label: 'App Releases', labelKey: 'shell.nav.appReleases', to: '/tech/app-releases', icon: 'android' },
        { label: 'Logs', labelKey: 'shell.nav.logs', to: '/tech/logs', icon: 'article' },
        { label: 'Uploads', labelKey: 'analytics.nav.uploads', to: '/tech/uploads', icon: 'upload' },
        { label: 'Background Jobs', labelKey: 'analytics.nav.backgroundJobs', to: '/tech/background-jobs', icon: 'backup' },
      ],
    },
    {
      label: 'Costing', labelKey: 'shell.nav.costing',
      icon: 'expenses',
      children: [
        { label: 'WhatsApp', labelKey: 'shell.nav.whatsapp', to: '/costing/whatsapp', icon: 'whatsapp' },
        { label: 'OpenAI', labelKey: 'shell.nav.openai', to: '/costing/openai', icon: 'ai' },
      ],
    },
    {
      label: 'Security', labelKey: 'shell.nav.security',
      icon: 'shield',
      children: [
        { label: 'SonarQube', labelKey: 'shell.nav.sonarqube', to: '/security/sonarqube', icon: 'policy' },
        { label: 'Sign-in Security', labelKey: 'analytics.nav.signInSecurity', to: '/security/sign-in', icon: 'lock' },
      ],
    },
    {
      label: 'Testing', labelKey: 'shell.nav.testing',
      icon: 'rule',
      children: [
        { label: 'Unit Test Coverage', labelKey: 'shell.nav.unitTestCoverage', to: '/testing/unit-coverage', icon: 'percent' },
        { label: 'Stress Testing', labelKey: 'shell.nav.stressTesting', to: '/testing/stress', icon: 'speed' },
        { label: 'E2E Tests', labelKey: 'shell.nav.e2eTests', to: '/testing/e2e', icon: 'bug' },
        { label: 'Unit Test Runs', labelKey: 'analytics.nav.unitTests', to: '/testing/unit-runs', icon: 'rule' },
        { label: 'Manual Testing', labelKey: 'analytics.nav.manualTests', to: '/testing/manual', icon: 'tools' },
      ],
    },
    {
      label: 'Settings', labelKey: 'shell.nav.settings',
      icon: 'settings',
      children: [
        { label: 'Analytics Mails', labelKey: 'shell.nav.analyticsMails', to: '/settings/analytics-mails', icon: 'email' },
        { label: 'Alerts', labelKey: 'shell.nav.analyticsAlerts', to: '/settings/alerts', icon: 'notifications' },
      ],
    },
  ],
  modules: [],
} satisfies AppConfig;
