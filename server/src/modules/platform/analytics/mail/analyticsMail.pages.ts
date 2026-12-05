import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import { getStatusEnvironment } from '@observability/statusServices';
import type { AnalyticsEntity } from '../entity/shapes';

/**
 * Each dashboard a report can cover: the console route a section links back
 * to, and the `analytics.page.<copy>` namespace its heading is read from.
 *
 * The console's route table is `portals/analytics/src/pages/entity-analytics/
 * pages.ts`. The server cannot import it (no `@duncit/*` dependency, rule 40),
 * so the two paths per dashboard live here as data — a renamed route that is
 * not changed here sends readers to the console's home page, not to an error.
 */
export const ANALYTICS_MAIL_PAGES: Readonly<Record<AnalyticsEntity, { path: string; copy: string }>> = {
  USERS: { path: '/users', copy: 'users' },
  PODS: { path: '/pods', copy: 'pods' },
  CLUBS: { path: '/clubs', copy: 'clubs' },
  CLUB_ADMINS: { path: '/club-admins', copy: 'clubAdmins' },
  HOSTS: { path: '/hosts', copy: 'hosts' },
  VENUES: { path: '/venues', copy: 'venues' },
  REWARDS: { path: '/rewards', copy: 'rewards' },
  SHOP: { path: '/shop', copy: 'shop' },
  PET_STORE: { path: '/pet-store', copy: 'petStore' },
  VENUE_SERVICES: { path: '/venue-services', copy: 'venueServices' },
  INCENTIVES: { path: '/incentives', copy: 'incentives' },
  CHALLENGES: { path: '/challenges', copy: 'challenges' },
  GIG_JOBS: { path: '/gig-jobs', copy: 'gigJobs' },
  ADS: { path: '/advertising', copy: 'ads' },
  CRM_LEADS: { path: '/sales/leads', copy: 'crmLeads' },
  CRM_OUTREACH: { path: '/sales/outreach', copy: 'crmOutreach' },
  ONBOARDING: { path: '/sales/onboarding', copy: 'onboarding' },
  REVENUE: { path: '/revenue', copy: 'revenue' },
  PAYOUTS: { path: '/finance/payouts', copy: 'payouts' },
  EXPENSES: { path: '/finance/expenses', copy: 'expenses' },
  PAYMENT_HEALTH: { path: '/finance/payment-health', copy: 'paymentHealth' },
  PRODUCT: { path: '/product/overview', copy: 'product' },
  FUNNEL: { path: '/growth/funnel', copy: 'funnel' },
  MARKETING: { path: '/growth/marketing', copy: 'marketing' },
  CONTACTS: { path: '/growth/contacts', copy: 'contacts' },
  COMMUNICATIONS: { path: '/growth/communications', copy: 'communications' },
  EMAIL_VALIDATIONS: { path: '/growth/email-validations', copy: 'emailValidations' },
  CAMPAIGNS: { path: '/growth/campaigns', copy: 'campaigns' },
  SOCIAL: { path: '/growth/social', copy: 'social' },
  CONTENT_STUDIO: { path: '/growth/content-studio', copy: 'contentStudio' },
  WEBSITE_FORMS: { path: '/growth/website-forms', copy: 'websiteForms' },
  SUPPORT: { path: '/support/desk', copy: 'support' },
  LEGAL: { path: '/support/legal', copy: 'legal' },
  LEARNINGS: { path: '/support/learnings', copy: 'learnings' },
  TRUST_SAFETY: { path: '/support/trust-safety', copy: 'trustSafety' },
  HR: { path: '/team/hr', copy: 'hr' },
  STAFF_TARGETS: { path: '/team/targets', copy: 'staffTargets' },
  AI_USAGE: { path: '/tech/ai-usage', copy: 'aiUsage' },
  AI_LIMITS: { path: '/ai/limits', copy: 'aiLimits' },
  ASK_DUNCIT: { path: '/ai/ask-duncit', copy: 'askDuncit' },
  MCP_USAGE: { path: '/ai/mcp', copy: 'mcpUsage' },
  INTEL: { path: '/ai/intel', copy: 'intel' },
  SPEECH: { path: '/ai/speech', copy: 'speech' },
  DATABASE: { path: '/tech/database', copy: 'database' },
  ENV_KEYS: { path: '/tech/env-keys', copy: 'envKeys' },
  API_PERFORMANCE: { path: '/tech/api', copy: 'apiPerformance' },
  SERVER: { path: '/tech/server', copy: 'server' },
  APP_RELEASES: { path: '/tech/app-releases', copy: 'appReleases' },
  LOGS: { path: '/tech/logs', copy: 'logs' },
  UPLOADS: { path: '/tech/uploads', copy: 'uploads' },
  BACKGROUND_JOBS: { path: '/tech/background-jobs', copy: 'backgroundJobs' },
  WHATSAPP_COSTS: { path: '/costing/whatsapp', copy: 'whatsappCosts' },
  OPENAI_COSTS: { path: '/costing/openai', copy: 'openaiCosts' },
  SONARQUBE: { path: '/security/sonarqube', copy: 'sonarqube' },
  SIGN_IN_SECURITY: { path: '/security/sign-in', copy: 'signInSecurity' },
  TEST_COVERAGE: { path: '/testing/unit-coverage', copy: 'coverage' },
  STRESS_TESTS: { path: '/testing/stress', copy: 'stress' },
  E2E_TESTS: { path: '/testing/e2e', copy: 'e2e' },
  UNIT_TESTS: { path: '/testing/unit-runs', copy: 'unitTests' },
  MANUAL_TESTS: { path: '/testing/manual', copy: 'manualTests' },
  APP_INSIGHTS: { path: '/app-insights', copy: 'appInsights' },
  APP_INSIGHTS_ANDROID: { path: '/app-insights', copy: 'appInsightsAndroid' },
  APP_INSIGHTS_IOS: { path: '/app-insights', copy: 'appInsightsIos' },
  APP_DOWNLOADS: { path: '/app-downloads', copy: 'appDownloads' },
  GOOGLE_ANALYTICS: { path: '/google-analytics', copy: 'googleAnalytics' },
};

/** Every dashboard, in sidebar order — a report's sections follow it whatever order they were ticked in. */
export const ANALYTICS_ENTITIES = Object.keys(ANALYTICS_MAIL_PAGES) as AnalyticsEntity[];

const ENTITY_SET = new Set<string>(ANALYTICS_ENTITIES);

export const isAnalyticsEntity = (value: string): value is AnalyticsEntity => ENTITY_SET.has(value);

/** The reporting periods the dashboards offer; a report uses the same four. */
export const ANALYTICS_MAIL_PERIODS: readonly number[] = [7, 30, 90, 365];

/** The Analytics console in THIS environment — staging mails link to staging. */
export function analyticsConsoleUrl(path = ''): string {
  const registered = PORTAL_REGISTRY.find((portal) => portal.key === 'analytics')?.url ?? 'https://analytics.duncit.com/';
  const url = new URL(registered);
  if (getStatusEnvironment() === 'staging') url.hostname = `staging.${url.hostname}`;
  url.pathname = path || '/';
  return url.toString();
}
