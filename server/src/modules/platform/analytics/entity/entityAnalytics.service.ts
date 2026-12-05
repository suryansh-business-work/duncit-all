import type { ReadScope } from '@middleware/rbac';
import { resolvePeriod, type AnalyticsWindow, type PeriodRequest } from './window';
import { podAnalytics } from './pods.analytics';
import { clubAnalytics } from './clubs.analytics';
import { clubAdminAnalytics } from './clubAdmins.analytics';
import { hostAnalytics } from './hosts.analytics';
import { userAnalytics } from './users.analytics';
import { databaseAnalytics } from './database.analytics';
import { envKeyAnalytics } from './envKeys.analytics';
import { sonarAnalytics } from './sonar.analytics';
import { coverageAnalytics } from './coverage.analytics';
import { stressAnalytics } from './stress.analytics';
import { e2eAnalytics } from './e2e.analytics';
import { revenueAnalytics } from './revenue.analytics';
import { rewardsAnalytics } from './rewards.analytics';
import { shopAnalytics } from './shop.analytics';
import { venueAnalytics } from './venues.analytics';
import { marketingAnalytics } from './marketing.analytics';
import { communicationsAnalytics } from './communications.analytics';
import { supportAnalytics } from './support.analytics';
import { legalAnalytics } from './legal.analytics';
import { aiUsageAnalytics } from './aiUsage.analytics';
import { apiPerformanceAnalytics } from './apiPerformance.analytics';
import { serverAnalytics } from './server.analytics';
import { appReleaseAnalytics } from './appReleases.analytics';
import { funnelAnalytics } from './funnel.analytics';
import { petStoreAnalytics } from './petStore.analytics';
import { logsAnalytics } from './logs.analytics';
import { whatsappCostAnalytics } from './whatsappCosts.analytics';
import { openaiCostAnalytics } from './openaiCosts.analytics';
import { contactsAnalytics } from './contacts.analytics';
import { productAnalytics } from './product.analytics';
import { emailValidationsAnalytics } from './emailValidations.analytics';
import { appInsightsOverviewAnalytics } from './appInsightsOverview.analytics';
import { appInsightsAndroidAnalytics } from './appInsightsAndroid.analytics';
import { appInsightsIosAnalytics } from './appInsightsIos.analytics';
import { appDownloadsAnalytics } from './appDownloads.analytics';
import { googleAnalyticsAnalytics } from './googleAnalytics.analytics';
import { venueServicesAnalytics } from './venueServices.analytics';
import { incentivesAnalytics } from './incentives.analytics';
import { challengesAnalytics } from './challenges.analytics';
import { gigJobsAnalytics } from './gigJobs.analytics';
import { adsAnalytics } from './ads.analytics';
import { crmLeadsAnalytics } from './crmLeads.analytics';
import { crmOutreachAnalytics } from './crmOutreach.analytics';
import { onboardingAnalytics } from './onboarding.analytics';
import { payoutsAnalytics } from './payouts.analytics';
import { expensesAnalytics } from './expenses.analytics';
import { paymentHealthAnalytics } from './paymentHealth.analytics';
import { campaignsAnalytics } from './campaigns.analytics';
import { socialAnalytics } from './social.analytics';
import { contentStudioAnalytics } from './contentStudio.analytics';
import { websiteFormsAnalytics } from './websiteForms.analytics';
import { learningsAnalytics } from './learnings.analytics';
import { trustSafetyAnalytics } from './trustSafety.analytics';
import { hrAnalytics } from './hr.analytics';
import { staffTargetsAnalytics } from './staffTargets.analytics';
import { aiLimitsAnalytics } from './aiLimits.analytics';
import { askDuncitAnalytics } from './askDuncit.analytics';
import { mcpUsageAnalytics } from './mcpUsage.analytics';
import { intelAnalytics } from './intel.analytics';
import { speechAnalytics } from './speech.analytics';
import { uploadsAnalytics } from './uploads.analytics';
import { backgroundJobsAnalytics } from './backgroundJobs.analytics';
import { signInSecurityAnalytics } from './signInSecurity.analytics';
import { unitTestsAnalytics } from './unitTests.analytics';
import { manualTestsAnalytics } from './manualTests.analytics';
import type { Environment } from '@modules/ai/askBot/askBot.links';
import { DEFAULT_WEBSITE } from '@modules/platform/googleAnalytics/googleAnalytics.model';
import { analyticsTargetService } from '../goals/analyticsTarget.service';
import { consoleLink, resolveLinks, serverEnvironment, type ConsoleLink } from './links';
import { linkEverything, type AnalyticsEntity, type EntityAnalyticsSections } from './shapes';

/** `scope` is the reader's place (rbac `readScope`); only the Users page, which City and Zonal Admins read, applies it. */
const LOADERS: Record<
  AnalyticsEntity,
  (window: AnalyticsWindow, scope: ReadScope) => Promise<EntityAnalyticsSections>
> = {
  USERS: userAnalytics,
  PODS: podAnalytics,
  CLUBS: clubAnalytics,
  CLUB_ADMINS: clubAdminAnalytics,
  HOSTS: hostAnalytics,
  DATABASE: databaseAnalytics,
  ENV_KEYS: envKeyAnalytics,
  SONARQUBE: sonarAnalytics,
  TEST_COVERAGE: coverageAnalytics,
  STRESS_TESTS: stressAnalytics,
  E2E_TESTS: e2eAnalytics,
  REVENUE: revenueAnalytics,
  REWARDS: rewardsAnalytics,
  SHOP: shopAnalytics,
  VENUES: venueAnalytics,
  MARKETING: marketingAnalytics,
  COMMUNICATIONS: communicationsAnalytics,
  SUPPORT: supportAnalytics,
  LEGAL: legalAnalytics,
  AI_USAGE: aiUsageAnalytics,
  API_PERFORMANCE: apiPerformanceAnalytics,
  SERVER: serverAnalytics,
  APP_RELEASES: appReleaseAnalytics,
  FUNNEL: funnelAnalytics,
  PET_STORE: petStoreAnalytics,
  LOGS: logsAnalytics,
  WHATSAPP_COSTS: whatsappCostAnalytics,
  OPENAI_COSTS: openaiCostAnalytics,
  CONTACTS: contactsAnalytics,
  PRODUCT: productAnalytics,
  EMAIL_VALIDATIONS: emailValidationsAnalytics,
  APP_INSIGHTS: appInsightsOverviewAnalytics,
  APP_INSIGHTS_ANDROID: appInsightsAndroidAnalytics,
  APP_INSIGHTS_IOS: appInsightsIosAnalytics,
  APP_DOWNLOADS: appDownloadsAnalytics,
  GOOGLE_ANALYTICS: googleAnalyticsAnalytics,
  VENUE_SERVICES: venueServicesAnalytics,
  INCENTIVES: incentivesAnalytics,
  CHALLENGES: challengesAnalytics,
  GIG_JOBS: gigJobsAnalytics,
  ADS: adsAnalytics,
  CRM_LEADS: crmLeadsAnalytics,
  CRM_OUTREACH: crmOutreachAnalytics,
  ONBOARDING: onboardingAnalytics,
  PAYOUTS: payoutsAnalytics,
  EXPENSES: expensesAnalytics,
  PAYMENT_HEALTH: paymentHealthAnalytics,
  CAMPAIGNS: campaignsAnalytics,
  SOCIAL: socialAnalytics,
  CONTENT_STUDIO: contentStudioAnalytics,
  WEBSITE_FORMS: websiteFormsAnalytics,
  LEARNINGS: learningsAnalytics,
  TRUST_SAFETY: trustSafetyAnalytics,
  HR: hrAnalytics,
  STAFF_TARGETS: staffTargetsAnalytics,
  AI_LIMITS: aiLimitsAnalytics,
  ASK_DUNCIT: askDuncitAnalytics,
  MCP_USAGE: mcpUsageAnalytics,
  INTEL: intelAnalytics,
  SPEECH: speechAnalytics,
  UPLOADS: uploadsAnalytics,
  BACKGROUND_JOBS: backgroundJobsAnalytics,
  SIGN_IN_SECURITY: signInSecurityAnalytics,
  UNIT_TESTS: unitTestsAnalytics,
  MANUAL_TESTS: manualTestsAnalytics,
};

/**
 * The console each page's numbers are worked on, for every widget whose loader
 * names no page of its own — so no number on the Analytics console is a dead
 * end. Pages missing here set their links themselves (SonarQube links out to
 * SonarQube, for instance).
 */
const PAGE_LINKS: Partial<Record<AnalyticsEntity, ConsoleLink>> = {
  USERS: consoleLink('admin', '/users'),
  PODS: consoleLink('pods', '/pods'),
  CLUBS: consoleLink('clubs', '/clubs'),
  CLUB_ADMINS: consoleLink('club-admins', '/club-admins'),
  HOSTS: consoleLink('hosts', '/hosts'),
  DATABASE: consoleLink('tech', '/database/info'),
  ENV_KEYS: consoleLink('tech', '/'),
  STRESS_TESTS: consoleLink('tests', '/stress-testing/runs'),
  E2E_TESTS: consoleLink('tests', '/e2e/runs'),
  PET_STORE: consoleLink('ecomm-portal', '/'),
  PRODUCT: consoleLink('analytics', '/product/users'),
};

/** The pages whose every number can be narrowed to one city (see city.ts). */
export const CITY_ENTITIES: ReadonlySet<AnalyticsEntity> = new Set<AnalyticsEntity>(['PODS', 'CLUBS']);

/** The pages that can be narrowed to one platform — the ones read from the app's own events. */
const PLATFORMS = new Set(['ios', 'android', 'web', 'mweb']);
export const PLATFORM_ENTITIES: ReadonlySet<AnalyticsEntity> = new Set<AnalyticsEntity>(['PRODUCT']);

/** The pages that report on one Duncit website at a time. */
export const SITE_ENTITIES: ReadonlySet<AnalyticsEntity> = new Set<AnalyticsEntity>(['GOOGLE_ANALYTICS']);

export const entityAnalyticsService = {
  /** One page, its links built for `environment` — the reader's, or this server's for a mail. */
  async load(
    entity: AnalyticsEntity,
    request: PeriodRequest = {},
    environment: Environment = serverEnvironment(),
    scope: ReadScope = null
  ) {
    // A city asked of a page that cannot narrow to one is dropped, so the period never claims a filter it did not apply.
    const city = CITY_ENTITIES.has(entity) ? request.city : null;
    const platform =
      PLATFORM_ENTITIES.has(entity) && request.platform && PLATFORMS.has(request.platform) ? request.platform : null;
    const site = SITE_ENTITIES.has(entity) ? (request.site ?? DEFAULT_WEBSITE) : null;
    const window = resolvePeriod({ ...request, city, platform, site });
    // A goal belongs to a tile, not to a website, so one set for duncit.com must not judge the others.
    const goalsRead = site ? new Map<string, number>() : analyticsTargetService.goalsFor(entity);
    const [loaded, goals] = await Promise.all([LOADERS[entity](window, scope), goalsRead]);
    const pageLink = PAGE_LINKS[entity];
    const sections = pageLink ? linkEverything(loaded, pageLink) : loaded;
    const linked = resolveLinks(sections, environment);
    return {
      entity,
      period: {
        days: window.days,
        from: window.from.toISOString(),
        to: window.to.toISOString(),
        granularity: window.granularity,
        compare: window.compare,
        previous_from: window.prevFrom.toISOString(),
        previous_to: window.prevTo.toISOString(),
        city: window.city,
        platform: window.platform ?? null,
        site,
      },
      ...linked,
      kpis: analyticsTargetService.withTargets(linked.kpis, goals, window.days),
    };
  },
};
