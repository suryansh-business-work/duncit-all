import gql from 'graphql-tag';

/** Marketing: what Meta ads and WhatsApp recruiting really cost, read-only towards Meta. */
export const metaAdsTypeDefs = gql`
  "One Facebook app entry and which ads settings are saved on it. Never their values."
  type MetaAdsAppSettings {
    name: String!
    is_default: Boolean!
    has_ad_account_id: Boolean!
    has_ads_token: Boolean!
  }

  type MetaAdsAccountSync {
    ad_account_id: String!
    name: String!
    currency: String!
    "False when its settings are no longer saved; its history stays."
    configured: Boolean!
    syncing: Boolean!
    last_synced_at: String
    campaigns: Int!
    "Meta's reason the last read failed; empty otherwise."
    error: String!
  }

  type MetaAdsStatus {
    configured: Boolean!
    accounts: [MetaAdsAccountSync!]!
    apps: [MetaAdsAppSettings!]!
  }

  "One Meta campaign over its whole life, made in Duncit or in Ads Manager. Money is in currency, in whole units, without tax."
  type MetaAdCampaign {
    id: ID!
    ad_account_id: String!
    campaign_id: String!
    name: String!
    objective: String!
    status: String!
    currency: String!
    "What may be spent, not what was. Null when no daily budget is set."
    daily_budget: Float
    lifetime_budget: Float
    "CAMPAIGN, or AD_SET when the budgets are its ad sets' added up."
    budget_level: String
    created_time: String
    start_time: String
    stop_time: String
    "What was actually spent."
    spend: Float!
    impressions: Float!
    reach: Float!
    "Every click on the ad, link clicks included."
    clicks: Float!
    "Clicks through to the destination. Not joins."
    link_clicks: Float!
    "Meta's count of the outcome the campaign was set to get; null when Meta names none."
    results: Float
    "What a result is, as Meta names it, such as actions:link_click."
    result_type: String!
    cost_per_result: Float
    instagram_spend: Float!
    facebook_spend: Float!
    "Audience Network, Messenger and any other platform."
    other_spend: Float!
    targeted_places: [String!]!
    synced_at: String
  }

  type MetaAdCampaignTablePage {
    rows: [MetaAdCampaign!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  enum AdAcquisitionSource {
    META
    WHATSAPP
  }

  "A campaign about the topic. A Meta campaign recruiting for several places has a row for each."
  type AdAcquisitionCampaign {
    source: AdAcquisitionSource!
    id: ID!
    name: String!
    location: String!
    "LINK: from where it sends people. NAME: from its names. MULTIPLE or NONE: could not be told."
    location_basis: String!
    group_acquisition: Boolean!
    evidence: [String!]!
    tracking_links: [String!]!
    currency: String!
    "Null for a WhatsApp campaign."
    instagram_spend: Float
    other_meta_spend: Float
    "Null for a Meta campaign."
    whatsapp_spend: Float
    link_clicks: Float!
    messages_delivered: Int
    cost_is_estimate: Boolean!
    targeted_places: [String!]!
  }

  "What one place cost. Null money means Meta has not been read yet, which is not the same as nothing."
  type AdAcquisitionLocation {
    location: String!
    instagram_spend: Float
    other_meta_spend: Float
    whatsapp_spend: Float!
    total_spend: Float
    meta_link_clicks: Float!
    whatsapp_link_clicks: Float!
    whatsapp_messages_delivered: Float!
    meta_campaigns: Int!
    whatsapp_campaigns: Int!
  }

  type AdAcquisitionTrackingLink {
    code: String!
    label: String!
    source: String!
    medium: String!
    "Opens of the link. Not joins."
    link_clicks: Int!
    destination_url: String!
    location: String!
  }

  type AdAcquisitionReport {
    keyword: String!
    currency: String!
    meta_available: Boolean!
    meta_synced_at: String
    meta_error: String!
    "Over the group acquisition campaigns only."
    totals: AdAcquisitionLocation!
    locations: [AdAcquisitionLocation!]!
    campaigns: [AdAcquisitionCampaign!]!
    "About the topic but not recruiting for a group: not in any total."
    other_campaigns: [AdAcquisitionCampaign!]!
    tracking_links: [AdAcquisitionTrackingLink!]!
    "Charged in another currency than the report's, so not added into it."
    other_currency_campaigns: [String!]!
    "Meta's campaign total differs from the sum of its ads, so the rows here may be short."
    unreconciled_campaigns: [String!]!
    "Always null: nothing tells Duncit who joined a group from an ad or a message."
    group_joins: Int
  }

  extend type Query {
    "Whether Meta ads can be read, per ad account, and when they last were."
    metaAdsStatus: MetaAdsStatus!
    metaAdCampaignsTable(query: TableQueryInput): MetaAdCampaignTablePage!
    "Acquisition spend by place for campaigns about a topic, such as a sport."
    adAcquisitionReport(keyword: String!): AdAcquisitionReport!
  }

  extend type Mutation {
    "Reads the ad accounts' history from Meta now. Changes nothing on Meta and spends nothing."
    syncMetaAds: MetaAdsStatus!
  }
`;
