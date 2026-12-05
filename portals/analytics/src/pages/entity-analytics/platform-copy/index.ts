import { DATABASE_COPY } from './database';
import { ENV_KEYS_COPY } from './env-keys';
import { SONARQUBE_COPY } from './sonarqube';
import { COVERAGE_COPY } from './coverage';
import { STRESS_COPY } from './stress';
import { E2E_COPY } from './e2e';
import { REVENUE_COPY } from './revenue';
import { REWARDS_COPY } from './rewards';
import { SHOP_COPY } from './shop';
import { VENUES_COPY } from './venues';
import { FUNNEL_COPY } from './funnel';
import { MARKETING_COPY } from './marketing';
import { CONTACTS_COPY } from './contacts';
import { COMMUNICATIONS_COPY } from './communications';
import { EMAIL_VALIDATIONS_COPY } from './email-validations';
import { SUPPORT_COPY } from './support';
import { LEGAL_COPY } from './legal';
import { API_PERFORMANCE_COPY } from './api-performance';
import { SERVER_COPY } from './server';
import { AI_USAGE_COPY } from './ai-usage';
import { APP_RELEASES_COPY } from './app-releases';
import { LOGS_COPY } from './logs';
import { WHATSAPP_COSTS_COPY } from './whatsapp-costs';
import { OPENAI_COSTS_COPY } from './openai-costs';
import { PRODUCT_COPY } from './product';
import { APP_INSIGHTS_COPY } from './app-insights';
import { APP_DOWNLOADS_COPY } from './app-downloads';
import { GOOGLE_ANALYTICS_COPY } from './google-analytics';
import { VENUE_SERVICES_COPY } from './venue-services';
import { INCENTIVES_COPY } from './incentives';
import { CHALLENGES_COPY } from './challenges';
import { GIG_JOBS_COPY } from './gig-jobs';
import { ADS_COPY } from './ads';
import { CRM_LEADS_COPY } from './crm-leads';
import { CRM_OUTREACH_COPY } from './crm-outreach';
import { ONBOARDING_COPY } from './onboarding';
import { PAYOUTS_COPY } from './payouts';
import { EXPENSES_COPY } from './expenses';
import { PAYMENT_HEALTH_COPY } from './payment-health';
import { CAMPAIGNS_COPY } from './campaigns';
import { SOCIAL_COPY } from './social';
import { CONTENT_STUDIO_COPY } from './content-studio';
import { WEBSITE_FORMS_COPY } from './website-forms';
import { LEARNINGS_COPY } from './learnings';
import { TRUST_SAFETY_COPY } from './trust-safety';
import { HR_COPY } from './hr';
import { STAFF_TARGETS_COPY } from './staff-targets';
import { AI_LIMITS_COPY } from './ai-limits';
import { ASK_DUNCIT_COPY } from './ask-duncit';
import { MCP_USAGE_COPY } from './mcp-usage';
import { INTEL_COPY } from './intel';
import { SPEECH_COPY } from './speech';
import { UPLOADS_COPY } from './uploads';
import { BACKGROUND_JOBS_COPY } from './background-jobs';
import { SIGN_IN_SECURITY_COPY } from './sign-in-security';
import { UNIT_TESTS_COPY } from './unit-tests';
import { MANUAL_TESTS_COPY } from './manual-tests';
import type { PageCopy } from './types';

/**
 * The copy of every page past the first five, folded into one `PageCopy` so
 * copy.ts and slice-copy.ts can spread each part into the maps they already
 * serve. Server keys are prefixed per page (`db_`, `sonar_`, `e2e_`), so no two
 * pages ever claim the same key.
 */

const PAGES: readonly PageCopy[] = [
  DATABASE_COPY,
  ENV_KEYS_COPY,
  SONARQUBE_COPY,
  COVERAGE_COPY,
  STRESS_COPY,
  E2E_COPY,
  REVENUE_COPY,
  REWARDS_COPY,
  SHOP_COPY,
  VENUES_COPY,
  FUNNEL_COPY,
  MARKETING_COPY,
  CONTACTS_COPY,
  COMMUNICATIONS_COPY,
  EMAIL_VALIDATIONS_COPY,
  SUPPORT_COPY,
  LEGAL_COPY,
  API_PERFORMANCE_COPY,
  SERVER_COPY,
  AI_USAGE_COPY,
  APP_RELEASES_COPY,
  LOGS_COPY,
  WHATSAPP_COSTS_COPY,
  OPENAI_COSTS_COPY,
  PRODUCT_COPY,
  APP_INSIGHTS_COPY,
  APP_DOWNLOADS_COPY,
  GOOGLE_ANALYTICS_COPY,
  VENUE_SERVICES_COPY,
  INCENTIVES_COPY,
  CHALLENGES_COPY,
  GIG_JOBS_COPY,
  ADS_COPY,
  CRM_LEADS_COPY,
  CRM_OUTREACH_COPY,
  ONBOARDING_COPY,
  PAYOUTS_COPY,
  EXPENSES_COPY,
  PAYMENT_HEALTH_COPY,
  CAMPAIGNS_COPY,
  SOCIAL_COPY,
  CONTENT_STUDIO_COPY,
  WEBSITE_FORMS_COPY,
  LEARNINGS_COPY,
  TRUST_SAFETY_COPY,
  HR_COPY,
  STAFF_TARGETS_COPY,
  AI_LIMITS_COPY,
  ASK_DUNCIT_COPY,
  MCP_USAGE_COPY,
  INTEL_COPY,
  SPEECH_COPY,
  UPLOADS_COPY,
  BACKGROUND_JOBS_COPY,
  SIGN_IN_SECURITY_COPY,
  UNIT_TESTS_COPY,
  MANUAL_TESTS_COPY,
];

const merged = <K extends keyof PageCopy>(part: K): PageCopy[K] =>
  PAGES.reduce<PageCopy[K]>((all, page) => ({ ...all, ...page[part] }), {});

export const PLATFORM_COPY: PageCopy = {
  kpis: merged('kpis'),
  trends: merged('trends'),
  series: merged('series'),
  breakdowns: merged('breakdowns'),
  slices: merged('slices'),
  leaderboards: merged('leaderboards'),
  columns: merged('columns'),
};
