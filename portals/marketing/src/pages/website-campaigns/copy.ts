import type { WebsiteCampaignComponentType, WebsiteCampaignGoal, WebsiteCampaignLeadOutcome, WebsiteCampaignObjective } from '@duncit/gql-types';
import type { StatusColorMap } from '@duncit/ui';

/** The words only campaigns have, as Localization keys written out in full. */

export const OBJECTIVES = [
  'APP_DOWNLOADS',
  'POD_BOOKINGS',
  'REFERRALS',
  'USER_ACQUISITION',
  'CITY_LAUNCH',
  'OFFER',
  'FEATURE_ANNOUNCEMENT',
  'HOST_ONBOARDING',
  'CREATOR_ACQUISITION',
  'COMMUNITY_ONBOARDING',
  'ADVERTISER_ACQUISITION',
  'BRAND_PARTNERSHIP',
  'VENUE_ONBOARDING',
  'SUBSCRIPTION_OFFER',
  'DEMO_BOOKING',
  'LEAD_GENERATION',
  'OTHER',
] as const satisfies readonly WebsiteCampaignObjective[];

export const OBJECTIVE_LABEL: Readonly<Record<WebsiteCampaignObjective, string>> = {
  APP_DOWNLOADS: 'marketing.websiteCampaigns.objective.appDownloads',
  POD_BOOKINGS: 'marketing.websiteCampaigns.objective.podBookings',
  REFERRALS: 'marketing.websiteCampaigns.objective.referrals',
  USER_ACQUISITION: 'marketing.websiteCampaigns.objective.userAcquisition',
  CITY_LAUNCH: 'marketing.websiteCampaigns.objective.cityLaunch',
  OFFER: 'marketing.websiteCampaigns.objective.offer',
  FEATURE_ANNOUNCEMENT: 'marketing.websiteCampaigns.objective.featureAnnouncement',
  HOST_ONBOARDING: 'marketing.websiteCampaigns.objective.hostOnboarding',
  CREATOR_ACQUISITION: 'marketing.websiteCampaigns.objective.creatorAcquisition',
  COMMUNITY_ONBOARDING: 'marketing.websiteCampaigns.objective.communityOnboarding',
  ADVERTISER_ACQUISITION: 'marketing.websiteCampaigns.objective.advertiserAcquisition',
  BRAND_PARTNERSHIP: 'marketing.websiteCampaigns.objective.brandPartnership',
  VENUE_ONBOARDING: 'marketing.websiteCampaigns.objective.venueOnboarding',
  SUBSCRIPTION_OFFER: 'marketing.websiteCampaigns.objective.subscriptionOffer',
  DEMO_BOOKING: 'marketing.websiteCampaigns.objective.demoBooking',
  LEAD_GENERATION: 'marketing.websiteCampaigns.objective.leadGeneration',
  OTHER: 'marketing.websiteCampaigns.objective.other',
};

export const GOALS = ['CTA_CLICK', 'LEAD'] as const satisfies readonly WebsiteCampaignGoal[];

export const GOAL_LABEL: Readonly<Record<WebsiteCampaignGoal, string>> = {
  CTA_CLICK: 'marketing.websiteCampaigns.goal.ctaClick',
  LEAD: 'marketing.websiteCampaigns.goal.lead',
};

export const COMPONENT_TYPES = [
  'ANNOUNCEMENT_BAR',
  'HERO_BANNER',
  'PROMO_POPUP',
  'EXIT_INTENT_POPUP',
  'FLOATING_CTA',
  'INLINE_BANNER',
  'COUNTDOWN_BANNER',
  'STICKY_BOTTOM_BAR',
  'LEAD_FORM',
  'SLIDE_IN_CARD',
  'VIDEO_BANNER',
  'TAKEOVER',
  'LANDING_PAGE',
] as const satisfies readonly WebsiteCampaignComponentType[];

export const OUTCOMES = ['CREATED', 'DUPLICATE', 'CONTACT', 'FAILED'] as const satisfies readonly WebsiteCampaignLeadOutcome[];

export const OUTCOME_LABEL: Readonly<Record<WebsiteCampaignLeadOutcome, string>> = {
  CREATED: 'marketing.websiteCampaigns.outcome.created',
  DUPLICATE: 'marketing.websiteCampaigns.outcome.duplicate',
  CONTACT: 'marketing.websiteCampaigns.outcome.contact',
  FAILED: 'marketing.websiteCampaigns.outcome.failed',
};

export const OUTCOME_COLORS: StatusColorMap = { CREATED: 'success', DUPLICATE: 'info', CONTACT: 'default', FAILED: 'error' };
