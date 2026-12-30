import { graphDelete, graphGet, graphPost } from '../providers/meta';
import type { AdsConfig } from './boost.config';
import type { BoostCity, BoostFigures, BoostGoal, BoostSegment, SegmentKind } from './boost.types';

/**
 * Every call to Meta's Marketing API: the four objects a boost is made of
 * (campaign › ad set › creative › ad), switching them on and off, and reading
 * back how the ad did.
 */

/** Currencies Meta counts in whole units; every other one is sent in hundredths. */
const WHOLE_UNIT_CURRENCIES: ReadonlySet<string> = new Set(['CLP', 'COP', 'CRC', 'HUF', 'ISK', 'IDR', 'JPY', 'KRW', 'PYG', 'TWD', 'VND']);
const unitsPer = (currency: string): number => (WHOLE_UNIT_CURRENCIES.has(currency) ? 1 : 100);
export const minorUnits = (amount: number, currency: string): number => Math.round(amount * unitsPer(currency));
/** An amount as Meta answers it, back in whole units. */
export const majorUnits = (amount: number, currency: string): number => amount / unitsPer(currency);

const OBJECTIVES: Record<BoostGoal, { objective: string; optimization: string }> = {
  REACH: { objective: 'OUTCOME_AWARENESS', optimization: 'REACH' },
  TRAFFIC: { objective: 'OUTCOME_TRAFFIC', optimization: 'LINK_CLICKS' },
};

const act = (config: AdsConfig, edge = '') => `/act_${config.adAccountId}${edge}`;
const get = <T>(config: AdsConfig, path: string, params: Record<string, string>) => graphGet<T>(config.version, path, config.token, params);
const post = <T>(config: AdsConfig, path: string, params: Record<string, string>) => graphPost<T>(config.version, path, config.token, params);

export async function adAccountCurrency(config: AdsConfig): Promise<string> {
  const account = await get<{ currency?: string }>(config, act(config), { fields: 'currency' });
  return account.currency ?? '';
}

/** Meta's own list of cities, which is where a city's targeting key comes from. */
export async function searchCities(config: AdsConfig, q: string): Promise<BoostCity[]> {
  const found = await get<{ data?: { key: string; name?: string; region?: string }[] }>(config, '/search', {
    type: 'adgeolocation',
    location_types: JSON.stringify(['city']),
    q,
    limit: '10',
  });
  return (found.data ?? []).map((city) => ({ key: String(city.key), name: city.name ?? '', region: city.region ?? '' }));
}

export interface AdPlan {
  name: string;
  goal: BoostGoal;
  page_id: string;
  instagram_user_id: string;
  media_id: string;
  link_url: string;
  daily_budget: number;
  /** Set: Meta is given this for the whole run, and never spends past it. */
  total_budget?: number | null;
  currency: string;
  cities: BoostCity[];
  age_min: number;
  age_max: number;
  start: Date;
  end: Date;
}

export interface MadeAd {
  campaign_id: string;
  adset_id: string;
  ad_id: string;
}

const adSetFields = (plan: AdPlan, campaign_id: string): Record<string, string> => ({
  name: plan.name,
  campaign_id,
  ...(plan.total_budget
    ? { lifetime_budget: String(minorUnits(plan.total_budget, plan.currency)) }
    : { daily_budget: String(minorUnits(plan.daily_budget, plan.currency)) }),
  billing_event: 'IMPRESSIONS',
  optimization_goal: OBJECTIVES[plan.goal].optimization,
  bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
  ...(plan.goal === 'REACH' ? { promoted_object: JSON.stringify({ page_id: plan.page_id }) } : { destination_type: 'WEBSITE' }),
  targeting: JSON.stringify({
    geo_locations: { cities: plan.cities.map((city) => ({ key: city.key })) },
    age_min: plan.age_min,
    age_max: plan.age_max,
    publisher_platforms: ['instagram'],
    // Off, so Meta keeps to the ages picked instead of treating them as a hint.
    targeting_automation: { advantage_audience: 0 },
  }),
  start_time: plan.start.toISOString(),
  end_time: plan.end.toISOString(),
  status: 'PAUSED',
});

const creativeFields = (plan: AdPlan): Record<string, string> => ({
  name: plan.name,
  object_id: plan.page_id,
  instagram_user_id: plan.instagram_user_id,
  source_instagram_media_id: plan.media_id,
  ...(plan.link_url ? { call_to_action: JSON.stringify({ type: 'LEARN_MORE', value: { link: plan.link_url } }) } : {}),
});

/**
 * The whole ad, PAUSED at every level, so nothing is spent until it is started.
 * A step Meta refuses takes the campaign (and everything under it) back out.
 */
export async function createPausedAd(config: AdsConfig, plan: AdPlan): Promise<MadeAd> {
  const campaign = await post<{ id: string }>(config, act(config, '/campaigns'), {
    name: plan.name,
    objective: OBJECTIVES[plan.goal].objective,
    status: 'PAUSED',
    special_ad_categories: '[]',
    is_adset_budget_sharing_enabled: 'false',
  });
  try {
    const adset = await post<{ id: string }>(config, act(config, '/adsets'), adSetFields(plan, campaign.id));
    const creative = await post<{ id: string }>(config, act(config, '/adcreatives'), creativeFields(plan));
    const ad = await post<{ id: string }>(config, act(config, '/ads'), {
      name: plan.name,
      adset_id: adset.id,
      creative: JSON.stringify({ creative_id: creative.id }),
      status: 'PAUSED',
    });
    return { campaign_id: campaign.id, adset_id: adset.id, ad_id: ad.id };
  } catch (error) {
    // Best effort: a paused campaign spends nothing even when it cannot be removed, and the first error is the one to report.
    await graphDelete(config.version, `/${campaign.id}`, config.token).catch(() => undefined);
    throw error;
  }
}

/** Switch on from the bottom up: the campaign is the gate, so a failure on the way leaves nothing running. */
export async function startAd(config: AdsConfig, ids: MadeAd, end: Date): Promise<void> {
  await post(config, `/${ids.ad_id}`, { status: 'ACTIVE' });
  await post(config, `/${ids.adset_id}`, { status: 'ACTIVE', end_time: end.toISOString() });
  await post(config, `/${ids.campaign_id}`, { status: 'ACTIVE' });
}

export async function pauseAd(config: AdsConfig, campaign_id: string): Promise<void> {
  await post(config, `/${campaign_id}`, { status: 'PAUSED' });
}

interface InsightRow {
  spend?: string;
  impressions?: string;
  reach?: string;
  inline_link_clicks?: string;
  frequency?: string;
  age?: string;
  gender?: string;
  platform_position?: string;
}

const INSIGHT_FIELDS = 'spend,impressions,reach,inline_link_clicks,frequency';

const amount = (value: string | undefined) => Number(value) || 0;
const figuresOf = (row: InsightRow) => ({
  spend: amount(row.spend),
  impressions: amount(row.impressions),
  reach: amount(row.reach),
  link_clicks: amount(row.inline_link_clicks),
});

async function insightRows(config: AdsConfig, campaign_id: string, breakdowns = ''): Promise<InsightRow[]> {
  const page = await get<{ data?: InsightRow[] }>(config, `/${campaign_id}/insights`, {
    fields: INSIGHT_FIELDS,
    date_preset: 'maximum',
    limit: '200',
    ...(breakdowns ? { breakdowns } : {}),
  });
  return page.data ?? [];
}

const segmentsOf = (kind: SegmentKind, rows: InsightRow[], label: (row: InsightRow) => string): BoostSegment[] =>
  rows.map((row) => ({ kind, label: label(row), ...figuresOf(row) }));

export interface AdReading {
  delivery_status: string;
  review_feedback: string;
  metrics: BoostFigures;
  segments: BoostSegment[];
}

export async function readAd(config: AdsConfig, ids: MadeAd): Promise<AdReading> {
  const [ad, totals, audience, placement] = await Promise.all([
    get<{ effective_status?: string; ad_review_feedback?: { global?: Record<string, string> } }>(config, `/${ids.ad_id}`, {
      fields: 'effective_status,ad_review_feedback',
    }),
    insightRows(config, ids.campaign_id),
    insightRows(config, ids.campaign_id, 'age,gender'),
    insightRows(config, ids.campaign_id, 'publisher_platform,platform_position'),
  ]);
  const total = totals[0] ?? {};
  return {
    delivery_status: ad.effective_status ?? '',
    review_feedback: Object.values(ad.ad_review_feedback?.global ?? {}).join(' '),
    metrics: { ...figuresOf(total), frequency: amount(total.frequency) },
    segments: [
      ...segmentsOf('AUDIENCE', audience, (row) => `${row.age ?? ''} ${row.gender ?? ''}`.trim()),
      ...segmentsOf('PLACEMENT', placement, (row) => row.platform_position ?? ''),
    ],
  };
}
