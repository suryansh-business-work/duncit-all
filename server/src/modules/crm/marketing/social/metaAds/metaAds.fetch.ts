import { round2 } from '@utils/money';
import type { AdsConfig } from '../boost/boost.config';
import { majorUnits } from '../boost/boost.meta';
import { SocialApiError } from '../providers/http';
import { adsGet, adsList } from './metaAds.client';
import { linkUrlsIn } from './metaAds.links';
import type { MetaAdEntry, MetaCampaignSnapshot, PlatformFigures } from './metaAds.types';

/**
 * One ad account's whole history, as Meta holds it: every campaign, whether it
 * was made in Duncit or in Ads Manager, the finished, archived and deleted ones
 * included, as far back as Meta keeps figures (37 months).
 *
 * Meta refuses a campaign, ad set or ad LIST that asks for deleted ones, so
 * those are read from the figures, which give them when the ad filter asks.
 */

const CAMPAIGN_STATUSES = ['ACTIVE', 'PAUSED', 'ARCHIVED', 'IN_PROCESS', 'WITH_ISSUES'];
const AD_SET_STATUSES = [...CAMPAIGN_STATUSES, 'CAMPAIGN_PAUSED'];
const AD_STATUSES = [...AD_SET_STATUSES, 'ADSET_PAUSED', 'PENDING_REVIEW', 'DISAPPROVED', 'PREAPPROVED', 'PENDING_BILLING_INFO'];

const FIGURES = 'spend,impressions,clicks,inline_link_clicks';
const RESULT_FIELDS = 'results,cost_per_result';
/** Meta's code for a parameter it does not know. */
const INVALID_PARAMETER = 100;

interface CampaignRow {
  id: string;
  name?: string;
  objective?: string;
  effective_status?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  created_time?: string;
  start_time?: string;
  stop_time?: string;
}
interface AdSetRow {
  id: string;
  campaign_id: string;
  name?: string;
  effective_status?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  targeting?: { geo_locations?: Record<string, unknown> };
}
interface AdRow {
  id: string;
  campaign_id: string;
  adset_id?: string;
  name?: string;
  creative?: Record<string, unknown>;
}
interface FigureRow {
  campaign_id: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  inline_link_clicks?: string;
}
type ResultList = { indicator?: string; values?: { value?: string }[] }[];
interface TotalRow extends FigureRow {
  campaign_name?: string;
  objective?: string;
  results?: ResultList;
  cost_per_result?: ResultList;
}
interface PlatformRow extends FigureRow {
  ad_id: string;
  ad_name?: string;
  adset_id?: string;
  adset_name?: string;
  publisher_platform?: string;
}

const amount = (value: string | undefined): number => Number(value) || 0;
const moment = (value: string | undefined): Date | null => (value ? new Date(value) : null);

const statusParam = (statuses: string[]) => ({ effective_status: JSON.stringify(statuses) });
/** Figures of every ad, deleted ones too: Meta leaves them out unless asked by the ad's status. */
const EVERY_AD = { filtering: JSON.stringify([{ field: 'ad.effective_status', operator: 'IN', value: [...AD_STATUSES, 'DELETED'] }]) };

const figuresOf = (row: FigureRow | undefined) => ({
  spend: amount(row?.spend),
  impressions: amount(row?.impressions),
  clicks: amount(row?.clicks),
  link_clicks: amount(row?.inline_link_clicks),
});

async function totalRows(config: AdsConfig, path: string): Promise<TotalRow[]> {
  const ask = (extra: string) =>
    adsList<TotalRow>(config, path, {
      level: 'campaign',
      date_preset: 'maximum',
      fields: `campaign_id,campaign_name,objective,reach,${FIGURES}${extra}`,
      ...EVERY_AD,
    });
  try {
    return await ask(`,${RESULT_FIELDS}`);
  } catch (error) {
    if (!(error instanceof SocialApiError) || error.code !== INVALID_PARAMETER) throw error;
    // An API version without these two still has the spend; results then read as unknown.
    return ask('');
  }
}

/** The outcome count and its price, as Meta states them; the price is worked out only when Meta states none. */
function resultsOf(row: TotalRow | undefined, spend: number) {
  const value = row?.results?.[0]?.values?.[0]?.value;
  if (value === undefined) return { results: null, result_type: '', cost_per_result: null };
  const results = amount(value);
  const stated = row?.cost_per_result?.[0]?.values?.[0]?.value;
  let cost = stated === undefined ? null : amount(stated);
  if (cost === null && results > 0) cost = round2(spend / results);
  return { results, result_type: row?.results?.[0]?.indicator ?? '', cost_per_result: cost };
}

const budgetOf = (value: string | undefined, currency: string): number | null =>
  amount(value) > 0 ? majorUnits(amount(value), currency) : null;

function budgetsOf(campaign: CampaignRow, adSets: AdSetRow[], currency: string) {
  const own = { daily_budget: budgetOf(campaign.daily_budget, currency), lifetime_budget: budgetOf(campaign.lifetime_budget, currency) };
  if (own.daily_budget !== null || own.lifetime_budget !== null) return { ...own, budget_level: 'CAMPAIGN' as const };
  // An archived ad set no longer holds a budget.
  const live = adSets.filter((adSet) => adSet.effective_status !== 'ARCHIVED');
  const sum = (pick: (adSet: AdSetRow) => string | undefined) =>
    live.reduce((total, adSet) => total + amount(pick(adSet)), 0) || undefined;
  const daily = sum((adSet) => adSet.daily_budget);
  const lifetime = sum((adSet) => adSet.lifetime_budget);
  const found = { daily_budget: budgetOf(String(daily ?? ''), currency), lifetime_budget: budgetOf(String(lifetime ?? ''), currency) };
  return { ...found, budget_level: daily || lifetime ? ('AD_SET' as const) : null };
}

const placeName = (entry: unknown): string => {
  if (typeof entry === 'string') return entry;
  const place = (entry ?? {}) as { name?: string; address_string?: string };
  return place.name ?? place.address_string ?? '';
};

/** The names in an ad set's targeting: countries, cities, regions, areas and pinned places. */
function placesOf(adSets: AdSetRow[]): string[] {
  const names = adSets.flatMap((adSet) =>
    Object.entries(adSet.targeting?.geo_locations ?? {})
      // Says whether people live there or were recently there; it names no place.
      .filter(([kind]) => kind !== 'location_types')
      .flatMap(([, entries]) => (Array.isArray(entries) ? entries : []).map(placeName))
  );
  return [...new Set(names.filter(Boolean))];
}

const platformOf = (row: PlatformRow): PlatformFigures => ({ platform: row.publisher_platform ?? '', ...figuresOf(row) });

/** Each ad with what it spent on each platform; one Meta lists no more is kept from its figures. */
function adsOf(ads: AdRow[], rows: PlatformRow[]): MetaAdEntry[] {
  const entries = new Map<string, MetaAdEntry>(
    ads.map((ad) => [
      ad.id,
      { ad_id: ad.id, adset_id: ad.adset_id ?? '', name: ad.name ?? '', adset_name: '', link_urls: linkUrlsIn(ad.creative), platforms: [] },
    ])
  );
  for (const row of rows) {
    const entry = entries.get(row.ad_id) ?? {
      ad_id: row.ad_id,
      adset_id: row.adset_id ?? '',
      name: row.ad_name ?? '',
      adset_name: '',
      link_urls: [],
      platforms: [],
    };
    entry.adset_name = row.adset_name ?? entry.adset_name;
    entry.platforms.push(platformOf(row));
    entries.set(row.ad_id, entry);
  }
  return [...entries.values()];
}

const spendOn = (ads: MetaAdEntry[], wanted: (platform: string) => boolean): number =>
  round2(ads.flatMap((ad) => ad.platforms).reduce((total, p) => (wanted(p.platform) ? total + p.spend : total), 0));

/** The listed campaigns, and those only the figures still know, which are the deleted ones. */
function everyCampaign(listed: CampaignRow[], totals: TotalRow[]): CampaignRow[] {
  const known = new Set(listed.map((campaign) => campaign.id));
  const deleted = totals
    .filter((row) => !known.has(row.campaign_id))
    .map((row) => ({ id: row.campaign_id, name: row.campaign_name, objective: row.objective, effective_status: 'DELETED' }));
  return [...listed, ...deleted];
}

const byCampaign = <T extends { campaign_id: string }>(rows: T[]): Map<string, T[]> => {
  const grouped = new Map<string, T[]>();
  for (const row of rows) grouped.set(row.campaign_id, [...(grouped.get(row.campaign_id) ?? []), row]);
  return grouped;
};

export interface AccountSnapshot {
  name: string;
  currency: string;
  campaigns: MetaCampaignSnapshot[];
}

export async function fetchAccount(config: AdsConfig): Promise<AccountSnapshot> {
  const account = `/act_${config.adAccountId}`;
  const about = await adsGet<{ name?: string; currency?: string }>(config, account, { fields: 'name,currency' });
  const currency = about.currency ?? '';
  const campaigns = await adsList<CampaignRow>(config, `${account}/campaigns`, {
    fields: 'name,objective,effective_status,daily_budget,lifetime_budget,created_time,start_time,stop_time',
    ...statusParam(CAMPAIGN_STATUSES),
  });
  const adSets = byCampaign(
    await adsList<AdSetRow>(config, `${account}/adsets`, {
      fields: 'campaign_id,name,effective_status,daily_budget,lifetime_budget,targeting',
      ...statusParam(AD_SET_STATUSES),
    })
  );
  const ads = byCampaign(
    await adsList<AdRow>(config, `${account}/ads`, {
      fields: 'campaign_id,adset_id,name,creative{body,link_url,object_url,object_story_spec,asset_feed_spec,call_to_action}',
      ...statusParam(AD_STATUSES),
    })
  );
  const figureRows = await totalRows(config, `${account}/insights`);
  const totals = new Map(figureRows.map((row) => [row.campaign_id, row]));
  const platforms = byCampaign(
    await adsList<PlatformRow>(config, `${account}/insights`, {
      level: 'ad',
      date_preset: 'maximum',
      breakdowns: 'publisher_platform',
      fields: `campaign_id,adset_id,adset_name,ad_id,ad_name,${FIGURES}`,
      ...EVERY_AD,
    })
  );

  return {
    name: about.name ?? '',
    currency,
    campaigns: everyCampaign(campaigns, figureRows).map((campaign) => {
      const sets = adSets.get(campaign.id) ?? [];
      const total = totals.get(campaign.id);
      const entries = adsOf(ads.get(campaign.id) ?? [], platforms.get(campaign.id) ?? []);
      const figures = figuresOf(total);
      return {
        campaign_id: campaign.id,
        name: campaign.name ?? '',
        objective: campaign.objective ?? '',
        status: campaign.effective_status ?? '',
        ...budgetsOf(campaign, sets, currency),
        created_time: moment(campaign.created_time),
        start_time: moment(campaign.start_time),
        stop_time: moment(campaign.stop_time),
        ...figures,
        reach: amount(total?.reach),
        ...resultsOf(total, figures.spend),
        instagram_spend: spendOn(entries, (p) => p === 'instagram'),
        facebook_spend: spendOn(entries, (p) => p === 'facebook'),
        other_spend: spendOn(entries, (p) => p !== 'instagram' && p !== 'facebook'),
        targeted_places: placesOf(sets),
        ads: entries,
      };
    }),
  };
}
