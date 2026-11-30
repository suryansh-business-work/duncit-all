/** What the lead is to Duncit — which team's pitch fits it. */
export type MarketingLeadPipeline = 'VENUE' | 'HOST' | 'BRAND' | 'INFLUENCER' | 'ADVERTISER' | 'GENERAL';
/** Where the conversation stands. CONVERTED and LOST are final. */
export type MarketingLeadStage = 'NEW' | 'CONTACTED' | 'REPLIED' | 'QUALIFIED' | 'CONVERTED' | 'LOST';
export type MarketingLeadSource = 'INSTAGRAM' | 'GOOGLE_PLACES' | 'WEB_SEARCH' | 'IMPORT' | 'MANUAL';
