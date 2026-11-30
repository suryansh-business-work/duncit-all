/** What the lead is to Duncit — which team's pitch fits it. */
export type MarketingLeadPipeline = 'VENUE' | 'HOST' | 'BRAND' | 'INFLUENCER' | 'ADVERTISER' | 'GENERAL';
/** Where the conversation stands. CONVERTED and LOST are final. */
export type MarketingLeadStage = 'NEW' | 'CONTACTED' | 'REPLIED' | 'QUALIFIED' | 'CONVERTED' | 'LOST';
export type MarketingLeadSource = 'INSTAGRAM' | 'GOOGLE_PLACES' | 'WEB_SEARCH' | 'IMPORT' | 'MANUAL';
/** The five CRM lead types (the API's CrmEntityType). */
export type CrmLeadType = 'VENUE_LEAD' | 'HOST_LEAD' | 'ECOMM_LEAD' | 'CREATOR_LEAD' | 'COMMUNITY_LEAD';
