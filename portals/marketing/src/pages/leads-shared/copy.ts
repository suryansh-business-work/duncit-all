import type { MarketingLeadPipeline, MarketingLeadSource, MarketingLeadStage } from './types';

/**
 * Every lead enum Outreach and Analytics render, mapped to its Localization
 * key. The keys are written out in full — never assembled from the enum — so
 * the translation gate can see that each one is used.
 */
export const PIPELINES: readonly MarketingLeadPipeline[] = ['VENUE', 'HOST', 'BRAND', 'INFLUENCER', 'ADVERTISER', 'GENERAL'];

export const PIPELINE_LABEL: Record<MarketingLeadPipeline, string> = {
  VENUE: 'marketing.leads.pipelineVenue',
  HOST: 'marketing.leads.pipelineHost',
  BRAND: 'marketing.leads.pipelineBrand',
  INFLUENCER: 'marketing.leads.pipelineInfluencer',
  ADVERTISER: 'marketing.leads.pipelineAdvertiser',
  GENERAL: 'marketing.leads.pipelineGeneral',
};

export const STAGE_LABEL: Record<MarketingLeadStage, string> = {
  NEW: 'marketing.leads.stageNew',
  CONTACTED: 'marketing.leads.stageContacted',
  REPLIED: 'marketing.leads.stageReplied',
  QUALIFIED: 'marketing.leads.stageQualified',
  CONVERTED: 'marketing.leads.stageConverted',
  LOST: 'marketing.leads.stageLost',
};

export const SOURCE_LABEL: Record<MarketingLeadSource, string> = {
  INSTAGRAM: 'marketing.leads.sourceInstagram',
  GOOGLE_PLACES: 'marketing.leads.sourceGooglePlaces',
  WEB_SEARCH: 'marketing.leads.sourceWebSearch',
  IMPORT: 'marketing.leads.sourceImport',
  MANUAL: 'marketing.leads.sourceManual',
};
