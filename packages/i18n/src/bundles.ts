import { catalogueBranch, flattenCatalogue, type NestedCatalogue } from './catalogue';
import { ADMIN_BUNDLE } from './bundles/admin';
import { ADS_BUNDLE } from './bundles/ads';
import { ANALYTICS_BUNDLE } from './bundles/analytics';
import { ANALYTICS_CLICKSTREAM_BUNDLE } from './bundles/analytics-clickstream';
import { ANALYTICS_APP_DOWNLOADS_BUNDLE } from './bundles/analytics-app-downloads';
import { AI_BUNDLE } from './bundles/ai';
import { AI_MONITORING_BUNDLE } from './bundles/ai-monitoring';
import { CAMPAIGN_HISTORY_BUNDLE } from './bundles/campaign-history';
import { CAPTCHA_BUNDLE } from './bundles/captcha';
import { CHALLENGE_BUNDLE } from './bundles/challenge';
import { CHANGE_REQUEST_BUNDLE } from './bundles/change-request';
import { CONTENT_REPORT_BUNDLE } from './bundles/content-report';
import { CRM_BUNDLE } from './bundles/crm';
import { CRM_APP_BUNDLE } from './bundles/crm-app';
import { CRM_WA_BUNDLE } from './bundles/crm-wa';
import { CRM_WA_GEN_BUNDLE } from './bundles/crm-wa-gen';
import { CRM_FUNNEL_BUNDLE } from './bundles/crm-funnel';
import { CRM_LEADS_DASHBOARD_BUNDLE } from './bundles/crm-leads-dashboard';
import { CRM_MY_ACTIVITY_BUNDLE } from './bundles/crm-my-activity';
import { GLOBAL_SEARCH_BUNDLE } from './bundles/global-search';
import { CRM_WA_LEADS_BUNDLE } from './bundles/crm-wa-leads';
import { DEVELOPERS_BUNDLE } from './bundles/developers';
import { ECOMM_PORTAL_BUNDLE } from './bundles/ecomm-portal';
import { ECOMM_STORE_BUNDLE } from './bundles/ecomm-store';
import { EARNINGS_BUNDLE } from './bundles/earnings';
import { EMPLOYEE_EXPENSE_BUNDLE } from './bundles/employee-expense';
import { EMPLOYEE_TARGETS_BUNDLE } from './bundles/employee-targets';
import { OTP_TIMER_BUNDLE } from './bundles/otp-timer';
import { POD_TIMELINE_BUNDLE } from './bundles/pod-timeline';
import { FINANCE_BUNDLE } from './bundles/finance';
import { GPU_BRIDGE_BUNDLE } from './bundles/gpu-bridge';
import { BOOKING_TERMS_BUNDLE } from './bundles/booking-terms';
import { GRIEVANCE_BUNDLE } from './bundles/grievance';
import { VENUE_KIT_BUNDLE } from './bundles/venue-kit';
import { VENUE_PLANS_BUNDLE } from './bundles/venue-plans';
import { VENUE_PLAN_REQUESTS_BUNDLE } from './bundles/venue-plan-requests';
import { EARN_ROLES_BUNDLE } from './bundles/earn-roles';
import { ONBOARDING_MEETING_BUNDLE } from './bundles/onboarding-meeting';
import { EXTERNAL_SURVEYS_BUNDLE } from './bundles/external-surveys';
import { EXTERNAL_SURVEY_RECORDS_BUNDLE } from './bundles/external-survey-records';
import { SURVEY_PUBLIC_BUNDLE } from './bundles/survey-public';
import { HEALTH_APPEAL_BUNDLE } from './bundles/health-appeal';
import { DISCOVER_NEARBY_BUNDLE } from './bundles/discover-nearby';
import { ASK_DUNCIT_BUNDLE } from './bundles/ask-duncit';
import { AI_ASK_DUNCIT_BUNDLE } from './bundles/ai-ask-duncit';
import { AI_LIMITS_BUNDLE } from './bundles/ai-limits';
import { AI_USAGE_LIMITS_BUNDLE } from './bundles/ai-usage-limits';
import { LEGAL_BUNDLE } from './bundles/legal';
import { LOCALIZATION_BUNDLE } from './bundles/localization';
import { TARGETS_BUNDLE } from './bundles/targets';
import { ENGAGEMENT_BUNDLE } from './bundles/engagement';
import { LEARNING_BUNDLE } from './bundles/learning';
import { MAIL_PREFERENCE_BUNDLE } from './bundles/mail-preference';
import { EMAIL_WARMUP_BUNDLE } from './bundles/email-warmup';
import { NOTETAKER_BUNDLE } from './bundles/notetaker';
import { MEDIA_BUNDLE } from './bundles/media';
import { AD_REQUEST_BUNDLE } from './bundles/ad-request';
import { UI_BUNDLE } from './bundles/ui';
import { VERIFICATION_BUNDLE } from './bundles/verification';
import { ONBOARDING_INTEGRATIONS_BUNDLE } from './bundles/onboarding-integrations';
import { STRATEGIC_BUNDLE } from './bundles/strategic';
import { WITHDRAW_BUNDLE } from './bundles/withdraw';
import { AVAILABILITY_BUNDLE } from './bundles/availability';
import { PUBLIC_PAGE_BUNDLE } from './bundles/public-page';
import { VENUE_SETTINGS_BUNDLE } from './bundles/venue-settings';
import { VENUE_FOOD_OWNER_BUNDLE } from './bundles/venue-food-owner';
import { VENUE_RENTALS_BUNDLE } from './bundles/venue-rentals';
import { VENUE_APP_BUNDLE } from './bundles/venue-app';
import { STUDIO_APP_BUNDLE } from './bundles/studio-app';
import { VENUE_SMART_BUNDLE } from './bundles/venue-smart';
import { VENUE_SMART_POS_BUNDLE } from './bundles/venue-smart-pos';
import { VENUE_SMART_ORDERS_BUNDLE } from './bundles/venue-smart-orders';
import { VENUE_SMART_FLOOR_BUNDLE } from './bundles/venue-smart-floor';
import { VENUE_SMART_CAMERAS_BUNDLE } from './bundles/venue-smart-cameras';
import { VENUE_SMART_WEB_FLOOR_BUNDLE } from './bundles/venue-smart-web-floor';
import { VENUE_SMART_WEB_POS_BUNDLE } from './bundles/venue-smart-web-pos';
import { VENUE_REPUTATION_BUNDLE } from './bundles/venue-reputation';
import { VENUE_FEEDBACK_BUNDLE } from './bundles/venue-feedback';
import { STUDIO_MENU_BUNDLE } from './bundles/studio-menu';
import { VENUE_PRICING_BUNDLE } from './bundles/venue-pricing';
import { GIG_JOBS_BUNDLE } from './bundles/gig-jobs';
import { MCP_BUNDLE } from './bundles/mcp';
import { UPLOADS_BUNDLE } from './bundles/uploads';
import { WORKFLOWS_BUNDLE } from './bundles/workflows';
import { AGENTS_BUNDLE } from './bundles/agents';
import { LOYALTY_BUNDLE } from './bundles/loyalty';
import { TESTS_BUNDLE } from './bundles/tests';
import { TESTS_UNIT_BUNDLE } from './bundles/tests-unit';
import { TESTS_MANUAL_BUNDLE } from './bundles/tests-manual';
import { INTEL_BUNDLE } from './bundles/intel';
import { HR_BUNDLE } from './bundles/hr';
import { HR_EMPLOYEE_BUNDLE } from './bundles/hr-employee';
import { HR_SHARED_BUNDLE } from './bundles/hr-shared';
import { HR_OPS_BUNDLE } from './bundles/hr-ops';
import { FINANCE_PAYROLL_BUNDLE } from './bundles/finance-payroll';
import { EMPLOYEE_SELF_BUNDLE } from './bundles/employee-self';
import { POD_REQUESTS_BUNDLE } from './bundles/pod-requests';
import { CLUB_ADMIN_BUNDLE } from './bundles/club-admin';
import { FULFILMENT_BUNDLE } from './bundles/fulfilment';
import { PACKAGING_BUNDLE } from './bundles/packaging';
import { SESSION_BUNDLE } from './bundles/session';
import { LOCATION_BUNDLE } from './bundles/location';
import { MWEB_BUNDLE } from './bundles/mweb';
import { PARTNERS_BUNDLE } from './bundles/partners';
import { REGIONAL_BUNDLE } from './bundles/regional';
import { DIRECTORY_BUNDLE } from './bundles/directory';
import { POD_PRODUCT_BUNDLE } from './bundles/pod-product';
import { POLICY_ACCEPTANCE_BUNDLE } from './bundles/policy-acceptance';
import { PRIVACY_BUNDLE } from './bundles/privacy';
import { PRODUCTS_BUNDLE } from './bundles/products';
import { SHELL_BUNDLE } from './bundles/shell';
import { STATUS_BUNDLE } from './bundles/status';
import { MARKETING_BUNDLE } from './bundles/marketing';
import { MARKETING_AUDIENCE_BUNDLE } from './bundles/marketing-audience';
import { MARKETING_BOOSTS_BUNDLE } from './bundles/marketing-boosts';
import { MARKETING_CAMPAIGNS_BUNDLE } from './bundles/marketing-campaigns';
import { MARKETING_CAMPAIGNS_APP_BUNDLE } from './bundles/marketing-campaigns-app';
import { MARKETING_CAMPAIGNS_SOCIAL_BUNDLE } from './bundles/marketing-campaigns-social';
import { MARKETING_SOCIAL_GUIDE_BUNDLE } from './bundles/marketing-social-guide';
import { MARKETING_ALERTS_BUNDLE } from './bundles/marketing-alerts';
import { MARKETING_COMPETITORS_BUNDLE } from './bundles/marketing-competitors';
import { MARKETING_GOOGLE_DRIVE_BUNDLE } from './bundles/marketing-google-drive';
import { MARKETING_WEBSITE_BUNDLE } from './bundles/marketing-website';
import { MARKETING_CHATS_BUNDLE } from './bundles/marketing-chats';
import { MARKETING_FOLLOWERS_BUNDLE } from './bundles/marketing-followers';
import { MARKETING_PLANNER_BUNDLE } from './bundles/marketing-planner';
import { MARKETING_POST_INSIGHTS_BUNDLE } from './bundles/marketing-post-insights';
import { MARKETING_REPLY_OPTIONS_BUNDLE } from './bundles/marketing-reply-options';
import { MARKETING_COMMENTS_BUNDLE } from './bundles/marketing-comments';
import { MARKETING_VIDEO_GENERATION_BUNDLE } from './bundles/marketing-video-generation';
import { SOCIAL_CHATS_BUNDLE } from './bundles/social-chats';
import { ONBOARDING_BUNDLE } from './bundles/onboarding';
import { POD_FORM_BUNDLE } from './bundles/pod-form';
import { CLUB_FORM_BUNDLE } from './bundles/club-form';
import { POD_DETAILS_BUNDLE } from './bundles/pod-details';
import { SUPPORT_BUNDLE } from './bundles/support';
import { SLACK_ALERTS_BUNDLE } from './bundles/slack-alerts';
import { TABS_BUNDLE } from './bundles/tabs';
import { TECH_BUNDLE } from './bundles/tech';
import { SPEECH_BUNDLE } from './bundles/speech';
import { OPENWA_BUNDLE } from './bundles/openwa';
import { WHATSAPP_DELIVERY_BUNDLE } from './bundles/whatsapp-delivery';
import { TECH_MOBILE_BUNDLE } from './bundles/tech-mobile';
import { SIMULATOR_BUNDLE } from './bundles/simulator';
import { SIMULATOR_ADMIN_BUNDLE } from './bundles/simulator-admin';
import { SIMULATOR_STUDIO_BUNDLE } from './bundles/simulator-studio';
import { SIMULATOR_EDITOR_BUNDLE } from './bundles/simulator-editor';
import { WEBSITE_BUNDLE } from './bundles/website';
import { WEBSITE_APP_BUNDLE } from './bundles/website-app';
import { WHATSAPP_BUNDLE } from './bundles/whatsapp';

/**
 * The SHIPPED FALLBACK CATALOGUE — every user-facing key the client surfaces
 * know about, in the same nested shape as the server's Localization entries
 * (CLAUDE.md rule 38).
 *
 * It lives in this package rather than in each surface for two reasons:
 *  - mWeb and native must be identical (rule 27), and two hand-kept copies of
 *    the same `mweb.*` copy is exactly how they drift apart;
 *  - the admin panel seeds Localization > Translations from this registry, so
 *    a key added here is offered for translation without anyone re-typing it.
 *
 * The copy itself is split one file per namespace under `./bundles/`, and this
 * module only assembles them. Localization work runs in parallel across many
 * surfaces, and a single file would make every contributor edit the same lines;
 * a namespace per file means a new `mweb.*` key and a new `shell.*` key never
 * touch each other. Adding a namespace means adding a file AND a line in
 * SURFACE_BUNDLES below — the registry is what the admin seeder reads.
 *
 * Each surface still SHIPS its bundle — it re-exports the slice it renders, so
 * the copy is compiled into that build and available offline.
 */
export {
  ADMIN_BUNDLE,
  ADS_BUNDLE,
  ANALYTICS_BUNDLE,
  ANALYTICS_CLICKSTREAM_BUNDLE,
  ANALYTICS_APP_DOWNLOADS_BUNDLE,
  AI_BUNDLE,
  AI_MONITORING_BUNDLE,
  CAMPAIGN_HISTORY_BUNDLE,
  CAPTCHA_BUNDLE,
  AD_REQUEST_BUNDLE,
  CHALLENGE_BUNDLE,
  CONTENT_REPORT_BUNDLE,
  CRM_BUNDLE,
  CRM_APP_BUNDLE,
  CRM_WA_BUNDLE,
  CRM_WA_GEN_BUNDLE,
  CRM_FUNNEL_BUNDLE,
  CRM_LEADS_DASHBOARD_BUNDLE,
  CRM_MY_ACTIVITY_BUNDLE,
  GLOBAL_SEARCH_BUNDLE,
  CRM_WA_LEADS_BUNDLE,
  CHANGE_REQUEST_BUNDLE,
  DEVELOPERS_BUNDLE,
  ECOMM_PORTAL_BUNDLE,
  ECOMM_STORE_BUNDLE,
  EARNINGS_BUNDLE,
  EMPLOYEE_EXPENSE_BUNDLE,
  EMPLOYEE_TARGETS_BUNDLE,
  OTP_TIMER_BUNDLE,
  POD_TIMELINE_BUNDLE,
  FINANCE_BUNDLE,
  GRIEVANCE_BUNDLE,
  BOOKING_TERMS_BUNDLE,
  VENUE_KIT_BUNDLE,
  VENUE_PLANS_BUNDLE,
  VENUE_PLAN_REQUESTS_BUNDLE,
  EARN_ROLES_BUNDLE,
  ONBOARDING_MEETING_BUNDLE,
  EXTERNAL_SURVEYS_BUNDLE,
  EXTERNAL_SURVEY_RECORDS_BUNDLE,
  SURVEY_PUBLIC_BUNDLE,
  HEALTH_APPEAL_BUNDLE,
  DISCOVER_NEARBY_BUNDLE,
  ASK_DUNCIT_BUNDLE,
  AI_ASK_DUNCIT_BUNDLE,
  AI_LIMITS_BUNDLE,
  AI_USAGE_LIMITS_BUNDLE,
  LEGAL_BUNDLE,
  LOCALIZATION_BUNDLE,
  TARGETS_BUNDLE,
  ENGAGEMENT_BUNDLE,
  LEARNING_BUNDLE,
  MAIL_PREFERENCE_BUNDLE,
  EMAIL_WARMUP_BUNDLE,
  NOTETAKER_BUNDLE,
  MEDIA_BUNDLE,
  LOCATION_BUNDLE,
  MWEB_BUNDLE,
  PARTNERS_BUNDLE,
  REGIONAL_BUNDLE,
  DIRECTORY_BUNDLE,
  POD_PRODUCT_BUNDLE,
  POLICY_ACCEPTANCE_BUNDLE,
  PRIVACY_BUNDLE,
  PRODUCTS_BUNDLE,
  SESSION_BUNDLE,
  SHELL_BUNDLE,
  STATUS_BUNDLE,
  MARKETING_BUNDLE,
  MARKETING_AUDIENCE_BUNDLE,
  MARKETING_CAMPAIGNS_BUNDLE,
  MARKETING_CAMPAIGNS_APP_BUNDLE,
  MARKETING_CAMPAIGNS_SOCIAL_BUNDLE,
  MARKETING_SOCIAL_GUIDE_BUNDLE,
  MARKETING_CHATS_BUNDLE,
  MARKETING_FOLLOWERS_BUNDLE,
  MARKETING_COMPETITORS_BUNDLE,
  MARKETING_GOOGLE_DRIVE_BUNDLE,
  MARKETING_WEBSITE_BUNDLE,
  MARKETING_PLANNER_BUNDLE,
  MARKETING_POST_INSIGHTS_BUNDLE,
  MARKETING_REPLY_OPTIONS_BUNDLE,
  MARKETING_ALERTS_BUNDLE,
  MARKETING_COMMENTS_BUNDLE,
  MARKETING_VIDEO_GENERATION_BUNDLE,
  GPU_BRIDGE_BUNDLE,
  SOCIAL_CHATS_BUNDLE,
  ONBOARDING_BUNDLE,
  POD_FORM_BUNDLE,
  CLUB_FORM_BUNDLE,
  POD_DETAILS_BUNDLE,
  SUPPORT_BUNDLE,
  SLACK_ALERTS_BUNDLE,
  TABS_BUNDLE,
  TECH_BUNDLE,
  SPEECH_BUNDLE,
  OPENWA_BUNDLE,
  WHATSAPP_DELIVERY_BUNDLE,
  TECH_MOBILE_BUNDLE,
  SIMULATOR_BUNDLE,
  SIMULATOR_ADMIN_BUNDLE,
  SIMULATOR_STUDIO_BUNDLE,
  SIMULATOR_EDITOR_BUNDLE,
  UI_BUNDLE,
  VERIFICATION_BUNDLE,
  ONBOARDING_INTEGRATIONS_BUNDLE,
  STRATEGIC_BUNDLE,
  WITHDRAW_BUNDLE,
  AVAILABILITY_BUNDLE,
  PUBLIC_PAGE_BUNDLE,
  VENUE_SETTINGS_BUNDLE,
  VENUE_FOOD_OWNER_BUNDLE,
  VENUE_RENTALS_BUNDLE,
  VENUE_APP_BUNDLE,
  STUDIO_APP_BUNDLE,
  VENUE_SMART_BUNDLE,
  VENUE_SMART_POS_BUNDLE,
  VENUE_SMART_ORDERS_BUNDLE,
  VENUE_SMART_FLOOR_BUNDLE,
  VENUE_SMART_CAMERAS_BUNDLE,
  VENUE_SMART_WEB_FLOOR_BUNDLE,
  VENUE_SMART_WEB_POS_BUNDLE,
  VENUE_REPUTATION_BUNDLE,
  VENUE_FEEDBACK_BUNDLE,
  STUDIO_MENU_BUNDLE,
  VENUE_PRICING_BUNDLE,
  GIG_JOBS_BUNDLE,
  MCP_BUNDLE,
  UPLOADS_BUNDLE,
  WORKFLOWS_BUNDLE,
  AGENTS_BUNDLE,
  LOYALTY_BUNDLE,
  TESTS_BUNDLE,
  TESTS_UNIT_BUNDLE,
  TESTS_MANUAL_BUNDLE,
  INTEL_BUNDLE,
  HR_BUNDLE,
  HR_EMPLOYEE_BUNDLE,
  HR_SHARED_BUNDLE,
  HR_OPS_BUNDLE,
  FINANCE_PAYROLL_BUNDLE,
  EMPLOYEE_SELF_BUNDLE,
  POD_REQUESTS_BUNDLE,
  CLUB_ADMIN_BUNDLE,
  FULFILMENT_BUNDLE,
  PACKAGING_BUNDLE,
  WEBSITE_APP_BUNDLE,
  WEBSITE_BUNDLE,
  WHATSAPP_BUNDLE,
};

const shellBranch = (key: string) => catalogueBranch(catalogueBranch(SHELL_BUNDLE, 'shell'), key);

/**
 * Just the venue's GST words and rule messages — `shell.foodTax.*` (the food
 * menu forms) and `shell.venueTax.*` (venue registration) — for the surfaces
 * that render them without the portal shell: mWeb and the native app.
 */
export const SHELL_FOOD_TAX_SLICE: NestedCatalogue = {
  shell: { foodTax: shellBranch('foodTax'), venueTax: shellBranch('venueTax') },
};
const partnersBranch = (key: string) => catalogueBranch(catalogueBranch(PARTNERS_BUNDLE, 'partners'), key);
/** A few keys of a branch, so a slice does not carry a whole page for two words. */
const only = (branch: NestedCatalogue, ...keys: readonly string[]): NestedCatalogue =>
  Object.fromEntries(Object.entries(branch).filter(([key]) => keys.includes(key)));

/**
 * "Your spaces" (`partners.venueSpaces`, `partners.venueSetup`): the shared spaces editor of
 * @duncit/availability-calendar, which the Partner app, mWeb and the Venues console all draw.
 */
export const VENUE_SPACES_SLICE: NestedCatalogue = {
  partners: { venueSpaces: partnersBranch('venueSpaces'), venueSetup: partnersBranch('venueSetup') },
};

/** Live Desk's words (`venueSmartWebFloor.liveDesk`) for the native apps, whose other Venue Smart screens carry their own bundles. */
export const VENUE_LIVE_DESK_SLICE: NestedCatalogue = {
  venueSmartWebFloor: { liveDesk: catalogueBranch(catalogueBranch(VENUE_SMART_WEB_FLOOR_BUNDLE, 'venueSmartWebFloor'), 'liveDesk') },
};

/**
 * The words of the Venue and Host Options pages the native app now draws
 * itself — Banner Kit and Banners (`shell.bannerKit`, `shell.podBanners`), the
 * formatted-text editor (`shell.richText`), the
 * venue setup pages (`partners.venueSetup`, `partners.venueSpaces`, `partners.registerVenuePage`), MCP and
 * Price Rules / the calendar's date switches (`venuePricing`) — the same keys
 * the Partner app renders, so the app reads its sentences offline too. Its
 * `shell` carries `foodTax` as well, so spreading it after
 * SHELL_FOOD_TAX_SLICE keeps that branch.
 */
export const NATIVE_STUDIO_SETUP_SLICE: NestedCatalogue = {
  ...VENUE_PRICING_BUNDLE,
  shell: {
    ...catalogueBranch(SHELL_FOOD_TAX_SLICE, 'shell'),
    bannerKit: shellBranch('bannerKit'),
    podBanners: shellBranch('podBanners'),
    // The formatted-text editor (RichTextField), in the web editor's words.
    richText: shellBranch('richText'),
    common: shellBranch('common'),
    a11y: shellBranch('a11y'),
  },
  partners: {
    a11y: partnersBranch('a11y'),
    venueSetup: partnersBranch('venueSetup'),
    venueSpaces: partnersBranch('venueSpaces'),
    // MCP: connecting Claude or ChatGPT to the partner's studio.
    mcp: partnersBranch('mcp'),
    // Registering and editing a venue (@duncit/venue-registration).
    registerVenuePage: partnersBranch('registerVenuePage'),
    venueListingsPage: partnersBranch('venueListingsPage'),
    page: partnersBranch('page'),
    common: partnersBranch('common'),
  },
};

const financeBranch = (key: string) => catalogueBranch(catalogueBranch(FINANCE_BUNDLE, 'finance'), key);

/**
 * What the Loyalty console ships: its own `loyalty` namespace, plus the Duncit
 * Coin and virtual gift card screens' `finance.*` branches — those screens
 * moved from Finance with their keys, so every stored translation still applies.
 */
export const LOYALTY_CONSOLE_CATALOGUE: NestedCatalogue = {
  ...LOYALTY_BUNDLE,
  ...HR_BUNDLE,
  finance: {
    duncitCoin: financeBranch('duncitCoin'),
    giftCards: financeBranch('giftCards'),
    referrals: financeBranch('referrals'),
    common: financeBranch('common'),
  },
  // The shared courier ship-to rules (@duncit/forms makeShipToSchema) behind a
  // gift card order's "Fix address" — one wording with mWeb, native and Partners.
  mweb: {
    address: {
      validation: catalogueBranch(catalogueBranch(catalogueBranch(MWEB_BUNDLE, 'mweb'), 'address'), 'validation'),
    },
  },
};

const brandStudioBranch = (key: string) => catalogueBranch(catalogueBranch(PARTNERS_BUNDLE, 'partners'), key);

/**
 * The words of the Brand Studio pages the native app draws itself — Your
 * Brands (list, details, pausing, deleting and deletion requests), the brand
 * wizard and Integrations, Product Returns, Deletion Refunds, pickup addresses
 * and the brand Analytics and Logs tabs — the same
 * `partners.*`, `shell.common` and `shell.brandConsole` keys the Partner app renders, so the app
 * reads its sentences offline too. Flatten it and merge it over a surface's
 * fallback (it shares the `partners` and `shell` namespaces with other slices).
 */
export const NATIVE_BRAND_STUDIO_SLICE: NestedCatalogue = {
  // Running an ad for a product (@duncit/ad-request-form) and a listing's packed size.
  ...AD_REQUEST_BUNDLE,
  ...PACKAGING_BUNDLE,
  partners: {
    // Three labels the listing editor borrows from other Partner pages.
    becomeHostPage: only(partnersBranch('becomeHostPage'), 'upload'),
    venueAvailabilityPage: only(partnersBranch('venueAvailabilityPage'), 'back', 'next'),
    a11y: partnersBranch('a11y'),
    common: brandStudioBranch('common'),
    ecommBrandPage: brandStudioBranch('ecommBrandPage'),
    brandDetails: brandStudioBranch('brandDetails'),
    brandWizard: brandStudioBranch('brandWizard'),
    brandPicker: brandStudioBranch('brandPicker'),
    integrations: brandStudioBranch('integrations'),
    deletionRequest: brandStudioBranch('deletionRequest'),
    deletionRefunds: brandStudioBranch('deletionRefunds'),
    returns: brandStudioBranch('returns'),
    orders: brandStudioBranch('orders'),
    warehouses: brandStudioBranch('warehouses'),
    listProductsPage: brandStudioBranch('listProductsPage'),
    productSettings: brandStudioBranch('productSettings'),
  },
  shell: {
    common: catalogueBranch(catalogueBranch(SHELL_BUNDLE, 'shell'), 'common'),
    brandConsole: catalogueBranch(catalogueBranch(SHELL_BUNDLE, 'shell'), 'brandConsole'),
    nav: only(shellBranch('nav'), 'documents', 'orders', 'settings'),
    a11y: only(shellBranch('a11y'), 'loading'),
  },
};

const adminBranch = (key: string) => catalogueBranch(catalogueBranch(ADMIN_BUNDLE, 'admin'), key);
/** The crop preset's labels, by their key under `admin.categories`. */
const CROP_PRESET_LABELS = new Set(['iconWidth', 'iconHeight']);

/**
 * What the Uploads console ships: its own `uploads` namespace, plus the keys of
 * the screens that moved in — Upload Settings from Admin (`admin.uploads.*`,
 * and the crop preset's Width / Height labels) and the Media Organizer from
 * Tech (`tech.mediaOrganizer.*`) — so every translation stored for them still
 * applies.
 */
export const UPLOADS_CONSOLE_CATALOGUE: NestedCatalogue = {
  ...UPLOADS_BUNDLE,
  admin: {
    uploads: adminBranch('uploads'),
    categories: Object.fromEntries(
      Object.entries(adminBranch('categories')).filter(([key]) => CROP_PRESET_LABELS.has(key)),
    ),
  },
  tech: { mediaOrganizer: catalogueBranch(catalogueBranch(TECH_BUNDLE, 'tech'), 'mediaOrganizer') },
};

/**
 * What the Analytics console ships: its own `analytics` namespace (the
 * Clickstream & Behaviour pages' `analytics.clickstream.*` included), plus the
 * Google Analytics website tags' `tech.googleAnalytics.*` keys — that screen
 * moved from Tech with its keys, so every stored translation still applies.
 */
export const ANALYTICS_CONSOLE_CATALOGUE: NestedCatalogue = {
  ...ANALYTICS_BUNDLE,
  analytics: {
    ...catalogueBranch(ANALYTICS_BUNDLE, 'analytics'),
    clickstream: catalogueBranch(catalogueBranch(ANALYTICS_CLICKSTREAM_BUNDLE, 'analytics'), 'clickstream'),
    appDownloads: catalogueBranch(catalogueBranch(ANALYTICS_APP_DOWNLOADS_BUNDLE, 'analytics'), 'appDownloads'),
  },
  tech: { googleAnalytics: catalogueBranch(catalogueBranch(TECH_BUNDLE, 'tech'), 'googleAnalytics') },
};

/** Every client bundle, by the surface that ships it. */
export const SURFACE_BUNDLES: Record<string, NestedCatalogue> = {
  admin: ADMIN_BUNDLE,
  ads: ADS_BUNDLE,
  analytics: ANALYTICS_BUNDLE,
  analyticsClickstream: ANALYTICS_CLICKSTREAM_BUNDLE,
  analyticsAppDownloads: ANALYTICS_APP_DOWNLOADS_BUNDLE,
  ai: AI_BUNDLE,
  aiMonitoring: AI_MONITORING_BUNDLE,
  campaignHistory: CAMPAIGN_HISTORY_BUNDLE,
  captcha: CAPTCHA_BUNDLE,
  challenge: CHALLENGE_BUNDLE,
  changeRequest: CHANGE_REQUEST_BUNDLE,
  contentReport: CONTENT_REPORT_BUNDLE,
  crm: CRM_BUNDLE,
  crmApp: CRM_APP_BUNDLE,
  crmWa: CRM_WA_BUNDLE,
  crmWaGen: CRM_WA_GEN_BUNDLE,
  crmFunnel: CRM_FUNNEL_BUNDLE,
  crmLeadsDash: CRM_LEADS_DASHBOARD_BUNDLE,
  crmMyActivity: CRM_MY_ACTIVITY_BUNDLE,
  globalSearch: GLOBAL_SEARCH_BUNDLE,
  crmWaLeads: CRM_WA_LEADS_BUNDLE,
  developers: DEVELOPERS_BUNDLE,
  ecommPortal: ECOMM_PORTAL_BUNDLE,
  ecommStore: ECOMM_STORE_BUNDLE,
  earnings: EARNINGS_BUNDLE,
  employeeExpense: EMPLOYEE_EXPENSE_BUNDLE,
  employeeTargets: EMPLOYEE_TARGETS_BUNDLE,
  otpTimer: OTP_TIMER_BUNDLE,
  podTimeline: POD_TIMELINE_BUNDLE,
  finance: FINANCE_BUNDLE,
  grievance: GRIEVANCE_BUNDLE,
  bookingTerms: BOOKING_TERMS_BUNDLE,
  venueKit: VENUE_KIT_BUNDLE,
  venuePlans: VENUE_PLANS_BUNDLE,
  venuePlanRequests: VENUE_PLAN_REQUESTS_BUNDLE,
  earnRoles: EARN_ROLES_BUNDLE,
  onboardingMeeting: ONBOARDING_MEETING_BUNDLE,
  externalSurveys: EXTERNAL_SURVEYS_BUNDLE,
  externalSurveyRecords: EXTERNAL_SURVEY_RECORDS_BUNDLE,
  surveyPublic: SURVEY_PUBLIC_BUNDLE,
  healthAppeal: HEALTH_APPEAL_BUNDLE,
  discoverNearby: DISCOVER_NEARBY_BUNDLE,
  askDuncit: ASK_DUNCIT_BUNDLE,
  aiAskDuncit: AI_ASK_DUNCIT_BUNDLE,
  aiLimits: AI_LIMITS_BUNDLE,
  aiUsageLimits: AI_USAGE_LIMITS_BUNDLE,
  legal: LEGAL_BUNDLE,
  localization: LOCALIZATION_BUNDLE,
  targets: TARGETS_BUNDLE,
  engagement: ENGAGEMENT_BUNDLE,
  learning: LEARNING_BUNDLE,
  mailPreference: MAIL_PREFERENCE_BUNDLE,
  emailWarmup: EMAIL_WARMUP_BUNDLE,
  notetaker: NOTETAKER_BUNDLE,
  media: MEDIA_BUNDLE,
  adRequest: AD_REQUEST_BUNDLE,
  ui: UI_BUNDLE,
  verification: VERIFICATION_BUNDLE,
  onboardingIntegrations: ONBOARDING_INTEGRATIONS_BUNDLE,
  strategic: STRATEGIC_BUNDLE,
  withdraw: WITHDRAW_BUNDLE,
  availability: AVAILABILITY_BUNDLE,
  publicPage: PUBLIC_PAGE_BUNDLE,
  venueSettings: VENUE_SETTINGS_BUNDLE,
  venueFoodOwner: VENUE_FOOD_OWNER_BUNDLE,
  venueRentals: VENUE_RENTALS_BUNDLE,
  venueApp: VENUE_APP_BUNDLE,
  studioApp: STUDIO_APP_BUNDLE,
  venueSmart: VENUE_SMART_BUNDLE,
  venueSmartPos: VENUE_SMART_POS_BUNDLE,
  venueSmartOrders: VENUE_SMART_ORDERS_BUNDLE,
  venueSmartFloor: VENUE_SMART_FLOOR_BUNDLE,
  venueSmartCameras: VENUE_SMART_CAMERAS_BUNDLE,
  venueSmartWebFloor: VENUE_SMART_WEB_FLOOR_BUNDLE,
  venueSmartWebPos: VENUE_SMART_WEB_POS_BUNDLE,
  venueReputation: VENUE_REPUTATION_BUNDLE,
  venueFeedback: VENUE_FEEDBACK_BUNDLE,
  studioMenu: STUDIO_MENU_BUNDLE,
  venuePricing: VENUE_PRICING_BUNDLE,
  gigJobs: GIG_JOBS_BUNDLE,
  mcp: MCP_BUNDLE,
  uploads: UPLOADS_BUNDLE,
  workflows: WORKFLOWS_BUNDLE,
  agents: AGENTS_BUNDLE,
  loyalty: LOYALTY_BUNDLE,
  tests: TESTS_BUNDLE,
  testsUnit: TESTS_UNIT_BUNDLE,
  testsManual: TESTS_MANUAL_BUNDLE,
  intel: INTEL_BUNDLE,
  hr: HR_BUNDLE,
  hrEmployee: HR_EMPLOYEE_BUNDLE,
  hrShared: HR_SHARED_BUNDLE,
  hrOps: HR_OPS_BUNDLE,
  financePayroll: FINANCE_PAYROLL_BUNDLE,
  employeeSelf: EMPLOYEE_SELF_BUNDLE,
  podRequests: POD_REQUESTS_BUNDLE,
  clubAdmin: CLUB_ADMIN_BUNDLE,
  fulfilment: FULFILMENT_BUNDLE,
  packaging: PACKAGING_BUNDLE,
  session: SESSION_BUNDLE,
  location: LOCATION_BUNDLE,
  mweb: MWEB_BUNDLE,
  partners: PARTNERS_BUNDLE,
  regional: REGIONAL_BUNDLE,
  directory: DIRECTORY_BUNDLE,
  podProduct: POD_PRODUCT_BUNDLE,
  policyAcceptance: POLICY_ACCEPTANCE_BUNDLE,
  privacy: PRIVACY_BUNDLE,
  products: PRODUCTS_BUNDLE,
  shell: SHELL_BUNDLE,
  status: STATUS_BUNDLE,
  marketing: MARKETING_BUNDLE,
  marketingAudience: MARKETING_AUDIENCE_BUNDLE,
  marketingCampaigns: MARKETING_CAMPAIGNS_BUNDLE,
  marketingCampaignsApp: MARKETING_CAMPAIGNS_APP_BUNDLE,
  marketingBoosts: MARKETING_BOOSTS_BUNDLE,
  marketingCampaignsSocial: MARKETING_CAMPAIGNS_SOCIAL_BUNDLE,
  marketingSocialGuide: MARKETING_SOCIAL_GUIDE_BUNDLE,
  marketingChats: MARKETING_CHATS_BUNDLE,
  marketingFollowers: MARKETING_FOLLOWERS_BUNDLE,
  marketingCompetitors: MARKETING_COMPETITORS_BUNDLE,
  marketingGoogleDrive: MARKETING_GOOGLE_DRIVE_BUNDLE,
  marketingWebsite: MARKETING_WEBSITE_BUNDLE,
  marketingPlanner: MARKETING_PLANNER_BUNDLE,
  marketingPostInsights: MARKETING_POST_INSIGHTS_BUNDLE,
  marketingReplyOptions: MARKETING_REPLY_OPTIONS_BUNDLE,
  marketingAlerts: MARKETING_ALERTS_BUNDLE,
  marketingComments: MARKETING_COMMENTS_BUNDLE,
  marketingVideoGeneration: MARKETING_VIDEO_GENERATION_BUNDLE,
  gpuBridge: GPU_BRIDGE_BUNDLE,
  socialChats: SOCIAL_CHATS_BUNDLE,
  onboarding: ONBOARDING_BUNDLE,
  podForm: POD_FORM_BUNDLE,
  clubForm: CLUB_FORM_BUNDLE,
  podDetailsPanel: POD_DETAILS_BUNDLE,
  support: SUPPORT_BUNDLE,
  slackAlerts: SLACK_ALERTS_BUNDLE,
  tabs: TABS_BUNDLE,
  tech: TECH_BUNDLE,
  techMobile: TECH_MOBILE_BUNDLE,
  speech: SPEECH_BUNDLE,
  openwa: OPENWA_BUNDLE,
  whatsappDelivery: WHATSAPP_DELIVERY_BUNDLE,
  simulator: SIMULATOR_BUNDLE,
  simulatorAdmin: SIMULATOR_ADMIN_BUNDLE,
  simulatorStudio: SIMULATOR_STUDIO_BUNDLE,
  simulatorEditor: SIMULATOR_EDITOR_BUNDLE,
  website: WEBSITE_BUNDLE,
  websiteApp: WEBSITE_APP_BUNDLE,
  whatsapp: WHATSAPP_BUNDLE,
};

/**
 * Every shipped key as flat `key -> default text`, deduplicated across
 * surfaces. The admin panel imports this to seed missing Translations rows.
 */
export function allFallbackEntries(): Record<string, string> {
  const merged: Record<string, string> = {};
  for (const bundle of Object.values(SURFACE_BUNDLES)) {
    Object.assign(merged, flattenCatalogue(bundle));
  }
  return merged;
}
