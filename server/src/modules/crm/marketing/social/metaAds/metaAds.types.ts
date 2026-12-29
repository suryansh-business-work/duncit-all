/** One ad account's history as Duncit keeps it. Money is in whole units of the account's currency. */

export interface PlatformFigures {
  /** Meta's publisher platform: instagram, facebook, audience_network, messenger. */
  platform: string;
  spend: number;
  impressions: number;
  clicks: number;
  link_clicks: number;
}

export interface MetaAdEntry {
  ad_id: string;
  adset_id: string;
  name: string;
  adset_name: string;
  /** Where the ad's own creative sends people. */
  link_urls: string[];
  platforms: PlatformFigures[];
}

export type BudgetLevel = 'CAMPAIGN' | 'AD_SET';

export interface MetaCampaignSnapshot {
  campaign_id: string;
  name: string;
  objective: string;
  status: string;
  /** What may be spent: never what was. Null when no such budget is set. */
  daily_budget: number | null;
  lifetime_budget: number | null;
  budget_level: BudgetLevel | null;
  created_time: Date | null;
  start_time: Date | null;
  stop_time: Date | null;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  link_clicks: number;
  /** Meta's own count of the outcome the campaign was set to get; null when it names none. */
  results: number | null;
  result_type: string;
  cost_per_result: number | null;
  instagram_spend: number;
  facebook_spend: number;
  other_spend: number;
  /** The places the ad sets aimed at, as Meta names them. */
  targeted_places: string[];
  ads: MetaAdEntry[];
}
