import type { AnalyticsPageSpec } from './pages';
import type { AnalyticsEntity } from './queries';

/**
 * The dashboards of the consoles built after the first ones, one list per
 * sidebar section. pages.ts places each list where its section stands.
 */

/** The translation keys arrive as literals: the localization gate finds them by searching the source. */
const page = (
  entity: AnalyticsEntity,
  path: string,
  dashboardId: string,
  title: string,
  subtitle: string
): AnalyticsPageSpec => ({ path, entity, title, subtitle, dashboardId });

/** What partners and members run around the pods: rentals and food, offers, challenges, gigs and ads. */
export const BUSINESS_PAGES: readonly AnalyticsPageSpec[] = [
  page('VENUE_SERVICES', '/venue-services', 'analytics.venueServices', 'analytics.page.venueServices.title', 'analytics.page.venueServices.subtitle'),
  page('INCENTIVES', '/incentives', 'analytics.incentives', 'analytics.page.incentives.title', 'analytics.page.incentives.subtitle'),
  page('CHALLENGES', '/challenges', 'analytics.challenges', 'analytics.page.challenges.title', 'analytics.page.challenges.subtitle'),
  page('GIG_JOBS', '/gig-jobs', 'analytics.gigJobs', 'analytics.page.gigJobs.title', 'analytics.page.gigJobs.subtitle'),
  page('ADS', '/advertising', 'analytics.ads', 'analytics.page.ads.title', 'analytics.page.ads.subtitle'),
];

/** How partners are found, contacted and brought on board. */
export const SALES_PAGES: readonly AnalyticsPageSpec[] = [
  page('CRM_LEADS', '/sales/leads', 'analytics.crmLeads', 'analytics.page.crmLeads.title', 'analytics.page.crmLeads.subtitle'),
  page('CRM_OUTREACH', '/sales/outreach', 'analytics.crmOutreach', 'analytics.page.crmOutreach.title', 'analytics.page.crmOutreach.subtitle'),
  page('ONBOARDING', '/sales/onboarding', 'analytics.onboarding', 'analytics.page.onboarding.title', 'analytics.page.onboarding.subtitle'),
];

/** Money going out, what Duncit spends, and whether payments go through. */
export const FINANCE_PAGES: readonly AnalyticsPageSpec[] = [
  page('PAYOUTS', '/finance/payouts', 'analytics.payouts', 'analytics.page.payouts.title', 'analytics.page.payouts.subtitle'),
  page('EXPENSES', '/finance/expenses', 'analytics.expenses', 'analytics.page.expenses.title', 'analytics.page.expenses.subtitle'),
  page('PAYMENT_HEALTH', '/finance/payment-health', 'analytics.paymentHealth', 'analytics.page.paymentHealth.title', 'analytics.page.paymentHealth.subtitle'),
];

/** Campaigns, social media, what Marketing makes and what visitors send the websites. */
export const GROWTH_PAGES: readonly AnalyticsPageSpec[] = [
  page('CAMPAIGNS', '/growth/campaigns', 'analytics.campaigns', 'analytics.page.campaigns.title', 'analytics.page.campaigns.subtitle'),
  page('SOCIAL', '/growth/social', 'analytics.social', 'analytics.page.social.title', 'analytics.page.social.subtitle'),
  page('CONTENT_STUDIO', '/growth/content-studio', 'analytics.contentStudio', 'analytics.page.contentStudio.title', 'analytics.page.contentStudio.subtitle'),
  page('WEBSITE_FORMS', '/growth/website-forms', 'analytics.websiteForms', 'analytics.page.websiteForms.title', 'analytics.page.websiteForms.subtitle'),
];

/** Learnings videos, and keeping members safe. */
export const SUPPORT_PAGES: readonly AnalyticsPageSpec[] = [
  page('LEARNINGS', '/support/learnings', 'analytics.learnings', 'analytics.page.learnings.title', 'analytics.page.learnings.subtitle'),
  page('TRUST_SAFETY', '/support/trust-safety', 'analytics.trustSafety', 'analytics.page.trustSafety.title', 'analytics.page.trustSafety.subtitle'),
];

/** The people who work at Duncit and the targets they work to. */
export const TEAM_PAGES: readonly AnalyticsPageSpec[] = [
  page('HR', '/team/hr', 'analytics.hr', 'analytics.page.hr.title', 'analytics.page.hr.subtitle'),
  page('STAFF_TARGETS', '/team/targets', 'analytics.staffTargets', 'analytics.page.staffTargets.title', 'analytics.page.staffTargets.subtitle'),
];

/** The AI Duncit runs on: limits, assistants, connectors, search and speech. */
export const AI_PAGES: readonly AnalyticsPageSpec[] = [
  page('AI_LIMITS', '/ai/limits', 'analytics.aiLimits', 'analytics.page.aiLimits.title', 'analytics.page.aiLimits.subtitle'),
  page('ASK_DUNCIT', '/ai/ask-duncit', 'analytics.askDuncit', 'analytics.page.askDuncit.title', 'analytics.page.askDuncit.subtitle'),
  page('MCP_USAGE', '/ai/mcp', 'analytics.mcpUsage', 'analytics.page.mcpUsage.title', 'analytics.page.mcpUsage.subtitle'),
  page('INTEL', '/ai/intel', 'analytics.intel', 'analytics.page.intel.title', 'analytics.page.intel.subtitle'),
  page('SPEECH', '/ai/speech', 'analytics.speech', 'analytics.page.speech.title', 'analytics.page.speech.subtitle'),
];

/** Files members and staff upload, and the work the server does in the background. */
export const TECH_PAGES: readonly AnalyticsPageSpec[] = [
  page('UPLOADS', '/tech/uploads', 'analytics.uploads', 'analytics.page.uploads.title', 'analytics.page.uploads.subtitle'),
  page('BACKGROUND_JOBS', '/tech/background-jobs', 'analytics.backgroundJobs', 'analytics.page.backgroundJobs.title', 'analytics.page.backgroundJobs.subtitle'),
];

/** Who signs in, and how. */
export const SECURITY_PAGES: readonly AnalyticsPageSpec[] = [
  page('SIGN_IN_SECURITY', '/security/sign-in', 'analytics.signInSecurity', 'analytics.page.signInSecurity.title', 'analytics.page.signInSecurity.subtitle'),
];

/** Unit test runs, manual test cases and regression reports. */
export const TESTING_PAGES: readonly AnalyticsPageSpec[] = [
  page('UNIT_TESTS', '/testing/unit-runs', 'analytics.unitTests', 'analytics.page.unitTests.title', 'analytics.page.unitTests.subtitle'),
  page('MANUAL_TESTS', '/testing/manual', 'analytics.manualTests', 'analytics.page.manualTests.title', 'analytics.page.manualTests.subtitle'),
];
