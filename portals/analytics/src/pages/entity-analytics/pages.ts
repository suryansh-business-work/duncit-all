import {
  AI_PAGES,
  BUSINESS_PAGES,
  FINANCE_PAGES,
  GROWTH_PAGES,
  SALES_PAGES,
  SECURITY_PAGES,
  SUPPORT_PAGES,
  TEAM_PAGES,
  TECH_PAGES,
  TESTING_PAGES,
} from './page-sections';
import type { AnalyticsEntity } from './queries';

/** One Analytics dashboard: the route, what it reports on, its heading copy and where its layout is saved. */
export interface AnalyticsPageSpec {
  path: string;
  entity: AnalyticsEntity;
  title: string;
  subtitle: string;
  /**
   * The key each person's arrangement of this dashboard is stored under.
   * Renaming one throws every saved layout away, so treat it like a column name.
   */
  dashboardId: string;
  /** True for a page that reads only the state of things now, so a period would change nothing. */
  periodless?: boolean;
  /** True for a page whose every number has a place, so it can be narrowed to one city. */
  cityFilter?: boolean;
  /** True for a page read from the app's own events, so it can be narrowed to one platform. */
  platformFilter?: boolean;
  /** A translation key for a standing note above the grid — what the page deliberately does not show. */
  note?: string;
}

/**
 * What Duncit sends and whether it went out. Also the Communications console's
 * Dashboard, which mounts this same spec — so a layout saved in one console is
 * the layout in the other.
 */
export const COMMUNICATIONS_PAGE: AnalyticsPageSpec = {
  path: '/growth/communications',
  entity: 'COMMUNICATIONS',
  title: 'analytics.page.communications.title',
  subtitle: 'analytics.page.communications.subtitle',
  dashboardId: 'analytics.communications',
};

/**
 * Every email address staff validated, in any console, and how each turned out.
 * Also Admin > Email Validations > Dashboard, which mounts this same spec — so a
 * layout saved in one console is the layout in the other.
 */
/**
 * App Downloads: the stores' official downloads beside what Duncit observes.
 * Listed in ANALYTICS_PAGES so its tiles can be mailed and alerted on, but
 * mounted by its own page (health cards, sync and the tables under the grid).
 */
export const APP_DOWNLOADS_PAGE: AnalyticsPageSpec = {
  path: '/app-downloads',
  entity: 'APP_DOWNLOADS',
  title: 'analytics.page.appDownloads.title',
  subtitle: 'analytics.page.appDownloads.subtitle',
  note: 'analytics.page.appDownloads.note',
  dashboardId: 'analytics.appDownloads',
};

export const EMAIL_VALIDATIONS_PAGE: AnalyticsPageSpec = {
  path: '/growth/email-validations',
  entity: 'EMAIL_VALIDATIONS',
  title: 'analytics.page.emailValidations.title',
  subtitle: 'analytics.page.emailValidations.subtitle',
  dashboardId: 'analytics.emailValidations',
};

/**
 * Members' contact syncs and the invites they sent — counts only, never a
 * phone-book entry. Also Marketing > Contacts, which mounts this same spec.
 */
export const CONTACTS_PAGE: AnalyticsPageSpec = {
  path: '/growth/contacts',
  entity: 'CONTACTS',
  title: 'analytics.page.contacts.title',
  subtitle: 'analytics.page.contacts.subtitle',
  dashboardId: 'analytics.contacts',
  note: 'analytics.page.contacts.note',
};

/**
 * Every log Duncit keeps. Also the Logs console's home, which mounts this same
 * spec — so a layout saved in one console is the layout in the other.
 */
export const LOGS_PAGE: AnalyticsPageSpec = {
  path: '/tech/logs',
  entity: 'LOGS',
  title: 'analytics.page.logs.title',
  subtitle: 'analytics.page.logs.subtitle',
  dashboardId: 'analytics.logs',
};

/**
 * What SonarQube says about the code. Also Tests → Code Quality → SonarQube, which
 * mounts this same spec — so a layout saved in one console is the layout in the other.
 */
export const SONARQUBE_PAGE: AnalyticsPageSpec = {
  path: '/security/sonarqube',
  entity: 'SONARQUBE',
  title: 'analytics.page.sonarqube.title',
  subtitle: 'analytics.page.sonarqube.subtitle',
  dashboardId: 'analytics.sonarqube',
};

/**
 * Who the members are and how they use the app. Also Admin > User Management >
 * Users Dashboard, which mounts this same spec — so a layout saved in one
 * console is the layout in the other.
 */
export const USERS_PAGE: AnalyticsPageSpec = {
  path: '/users',
  entity: 'USERS',
  title: 'analytics.page.users.title',
  subtitle: 'analytics.page.users.subtitle',
  dashboardId: 'analytics.users',
};

/**
 * How the app is used — people, sessions, screens and retention, from its own
 * events. The rest of the Product group (Screens, Funnels…) are their own pages.
 */
export const PRODUCT_PAGE: AnalyticsPageSpec = {
  path: '/product/overview',
  entity: 'PRODUCT',
  title: 'analytics.page.product.title',
  subtitle: 'analytics.page.product.subtitle',
  dashboardId: 'analytics.product',
  platformFilter: true,
  note: 'analytics.page.product.note',
};

/** The console's dashboards, in sidebar order. The first is where `/` lands. */
/**
 * The support desk: every way members reached support, how fast they were
 * answered, how they rated it and who did the work. Also the Support console's
 * Dashboard, which mounts this same spec — so a layout saved in one console is
 * the layout in the other.
 */
export const SUPPORT_PAGE: AnalyticsPageSpec = {
  path: '/support/desk',
  entity: 'SUPPORT',
  title: 'analytics.page.support.title',
  subtitle: 'analytics.page.support.subtitle',
  dashboardId: 'analytics.support',
};

export const ANALYTICS_PAGES: readonly AnalyticsPageSpec[] = [
  USERS_PAGE,
  {
    path: '/pods',
    entity: 'PODS',
    title: 'analytics.page.pods.title',
    subtitle: 'analytics.page.pods.subtitle',
    dashboardId: 'analytics.pods',
    cityFilter: true,
  },
  {
    path: '/clubs',
    entity: 'CLUBS',
    title: 'analytics.page.clubs.title',
    subtitle: 'analytics.page.clubs.subtitle',
    dashboardId: 'analytics.clubs',
    cityFilter: true,
  },
  {
    path: '/club-admins',
    entity: 'CLUB_ADMINS',
    title: 'analytics.page.clubAdmins.title',
    subtitle: 'analytics.page.clubAdmins.subtitle',
    dashboardId: 'analytics.clubAdmins',
  },
  {
    path: '/hosts',
    entity: 'HOSTS',
    title: 'analytics.page.hosts.title',
    subtitle: 'analytics.page.hosts.subtitle',
    dashboardId: 'analytics.hosts',
  },
  {
    path: '/venues',
    entity: 'VENUES',
    title: 'analytics.page.venues.title',
    subtitle: 'analytics.page.venues.subtitle',
    dashboardId: 'analytics.venues',
  },
  {
    path: '/rewards',
    entity: 'REWARDS',
    title: 'analytics.page.rewards.title',
    subtitle: 'analytics.page.rewards.subtitle',
    dashboardId: 'analytics.rewards',
  },
  {
    path: '/shop',
    entity: 'SHOP',
    title: 'analytics.page.shop.title',
    subtitle: 'analytics.page.shop.subtitle',
    dashboardId: 'analytics.shop',
  },
  {
    path: '/pet-store',
    entity: 'PET_STORE',
    title: 'analytics.page.petStore.title',
    subtitle: 'analytics.page.petStore.subtitle',
    dashboardId: 'analytics.petStore',
  },
  ...BUSINESS_PAGES,
  ...SALES_PAGES,
  {
    path: '/revenue',
    entity: 'REVENUE',
    title: 'analytics.page.revenue.title',
    subtitle: 'analytics.page.revenue.subtitle',
    dashboardId: 'analytics.revenue',
  },
  ...FINANCE_PAGES,
  PRODUCT_PAGE,
  APP_DOWNLOADS_PAGE,
  {
    path: '/growth/funnel',
    entity: 'FUNNEL',
    title: 'analytics.page.funnel.title',
    subtitle: 'analytics.page.funnel.subtitle',
    dashboardId: 'analytics.funnel',
  },
  {
    path: '/growth/marketing',
    entity: 'MARKETING',
    title: 'analytics.page.marketing.title',
    subtitle: 'analytics.page.marketing.subtitle',
    dashboardId: 'analytics.marketing',
  },
  CONTACTS_PAGE,
  COMMUNICATIONS_PAGE,
  EMAIL_VALIDATIONS_PAGE,
  ...GROWTH_PAGES,
  SUPPORT_PAGE,
  {
    path: '/support/legal',
    entity: 'LEGAL',
    title: 'analytics.page.legal.title',
    subtitle: 'analytics.page.legal.subtitle',
    dashboardId: 'analytics.legal',
  },
  ...SUPPORT_PAGES,
  ...TEAM_PAGES,
  {
    path: '/tech/ai-usage',
    entity: 'AI_USAGE',
    title: 'analytics.page.aiUsage.title',
    subtitle: 'analytics.page.aiUsage.subtitle',
    dashboardId: 'analytics.aiUsage',
  },
  ...AI_PAGES,
  {
    path: '/tech/database',
    entity: 'DATABASE',
    title: 'analytics.page.database.title',
    subtitle: 'analytics.page.database.subtitle',
    dashboardId: 'analytics.database',
    periodless: true,
  },
  {
    path: '/tech/env-keys',
    entity: 'ENV_KEYS',
    title: 'analytics.page.envKeys.title',
    subtitle: 'analytics.page.envKeys.subtitle',
    dashboardId: 'analytics.envKeys',
  },
  {
    path: '/tech/api',
    entity: 'API_PERFORMANCE',
    title: 'analytics.page.apiPerformance.title',
    subtitle: 'analytics.page.apiPerformance.subtitle',
    dashboardId: 'analytics.apiPerformance',
  },
  {
    path: '/tech/server',
    entity: 'SERVER',
    title: 'analytics.page.server.title',
    subtitle: 'analytics.page.server.subtitle',
    dashboardId: 'analytics.server',
  },
  {
    path: '/tech/app-releases',
    entity: 'APP_RELEASES',
    title: 'analytics.page.appReleases.title',
    subtitle: 'analytics.page.appReleases.subtitle',
    dashboardId: 'analytics.appReleases',
  },
  LOGS_PAGE,
  ...TECH_PAGES,
  {
    path: '/costing/whatsapp',
    entity: 'WHATSAPP_COSTS',
    title: 'analytics.page.whatsappCosts.title',
    subtitle: 'analytics.page.whatsappCosts.subtitle',
    dashboardId: 'analytics.whatsappCosts',
  },
  {
    path: '/costing/openai',
    entity: 'OPENAI_COSTS',
    title: 'analytics.page.openaiCosts.title',
    subtitle: 'analytics.page.openaiCosts.subtitle',
    dashboardId: 'analytics.openaiCosts',
  },
  SONARQUBE_PAGE,
  ...SECURITY_PAGES,
  {
    path: '/testing/unit-coverage',
    entity: 'TEST_COVERAGE',
    title: 'analytics.page.coverage.title',
    subtitle: 'analytics.page.coverage.subtitle',
    dashboardId: 'analytics.coverage',
  },
  {
    path: '/testing/stress',
    entity: 'STRESS_TESTS',
    title: 'analytics.page.stress.title',
    subtitle: 'analytics.page.stress.subtitle',
    dashboardId: 'analytics.stress',
  },
  {
    path: '/testing/e2e',
    entity: 'E2E_TESTS',
    title: 'analytics.page.e2e.title',
    subtitle: 'analytics.page.e2e.subtitle',
    dashboardId: 'analytics.e2e',
  },
  ...TESTING_PAGES,
];
