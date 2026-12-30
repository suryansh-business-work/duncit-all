import type { outboundFetch } from '@utils/outboundFetch';

/**
 * Meta's Marketing API as the tests answer for it: one ad account (act_42) with
 * an ads-manager campaign recruiting for a WhatsApp group, a boost-like campaign
 * whose budget sits on its ad sets, and an archived one with nothing left.
 */

export const GROUP_INVITE = 'https://chat.whatsapp.com/RajNagarExtInvite';

export const CAMPAIGNS = [
  {
    id: 'c1',
    name: 'Box Cricket RNE - WhatsApp group join',
    objective: 'OUTCOME_TRAFFIC',
    effective_status: 'ACTIVE',
    daily_budget: '20000',
    created_time: '2026-12-27T05:00:00+0530',
    start_time: '2026-12-27T06:00:00+0530',
  },
  { id: 'c2', name: 'Sunday Cricket Pod', effective_status: 'PAUSED', created_time: '2026-12-20T05:00:00+0530' },
  { id: 'c3', name: 'Old Badminton', effective_status: 'ARCHIVED' },
];

export const AD_SETS = [
  {
    id: 's1',
    campaign_id: 'c1',
    campaign_name: 'Box Cricket RNE - WhatsApp group join',
    objective: 'OUTCOME_TRAFFIC',
    effective_status: 'ACTIVE',
    targeting: {
      geo_locations: {
        cities: [{ name: 'Ghaziabad' }],
        custom_locations: [{ address_string: 'Raj Nagar Extension' }, {}],
        countries: ['IN'],
        location_types: ['home', 'recent'],
        radius: 5,
      },
    },
  },
  { id: 's2', campaign_id: 'c2', effective_status: 'PAUSED', lifetime_budget: '50000' },
  { id: 's2b', campaign_id: 'c2', effective_status: 'PAUSED', lifetime_budget: '25000' },
  { id: 's2c', campaign_id: 'c2', effective_status: 'ARCHIVED', lifetime_budget: '99999' },
];

export const ADS = [
  { id: 'a1', campaign_id: 'c1', adset_id: 's1', name: 'Join video', creative: { object_story_spec: { video_data: { message: `Join us: ${GROUP_INVITE}.` } } } },
  { id: 'a2', campaign_id: 'c2', adset_id: 's2', name: 'Pod poster', creative: { link_url: 'https://mweb.duncit.com/club/cricket-champs-vasundhara/pod/p1' } },
  { id: 'a3', campaign_id: 'c3' },
];

export const TOTALS = [
  {
    campaign_id: 'c1',
    campaign_name: 'Box Cricket RNE - WhatsApp group join',
    objective: 'OUTCOME_TRAFFIC',
    spend: '120.5',
    impressions: '1000',
    reach: '800',
    clicks: '60',
    inline_link_clicks: '40',
    results: [{ indicator: 'actions:link_click', values: [{ value: '40' }] }],
    cost_per_result: [{ indicator: 'actions:link_click', values: [{ value: '3.01' }] }],
  },
  { campaign_id: 'c2', campaign_name: 'Sunday Cricket Pod', spend: '50', impressions: '200', reach: '150', clicks: '9', inline_link_clicks: '5', results: [{ values: [{ value: '4' }] }] },
];

export const PLATFORM_ROWS = [
  { campaign_id: 'c1', adset_id: 's1', adset_name: 'Ghaziabad 18-40', ad_id: 'a1', publisher_platform: 'instagram', spend: '100.5', impressions: '900', clicks: '50', inline_link_clicks: '35' },
  { campaign_id: 'c1', adset_id: 's1', ad_id: 'a1', publisher_platform: 'facebook', spend: '15', impressions: '80', clicks: '8', inline_link_clicks: '4' },
  { campaign_id: 'c1', adset_id: 's1', ad_id: 'a1', publisher_platform: 'audience_network', spend: '5', impressions: '20', clicks: '2', inline_link_clicks: '1' },
  { campaign_id: 'c2', adset_id: 's2', ad_id: 'a2', publisher_platform: 'instagram', spend: '30' },
  // An ad Meta no longer lists, still in the figures.
  { campaign_id: 'c2', adset_id: 's2', adset_name: 'Weekend', ad_id: 'gone', ad_name: 'Deleted reel', spend: '20' },
];

export interface Reply {
  status?: number;
  body: unknown;
}

export type Override = (url: URL) => Reply | undefined;

const PATHS: Record<string, unknown> = {
  '/act_42': { name: 'Duncit Ads', currency: 'INR' },
  '/act_42/campaigns': { data: CAMPAIGNS },
  '/act_42/adsets': { data: AD_SETS },
  '/act_42/ads': { data: ADS },
};

function usual(url: URL): Reply {
  const path = url.pathname.replace(/^\/v\d+\.\d+/, '');
  // Meta refuses a list that asks for deleted objects.
  if (url.searchParams.get('effective_status')?.includes('DELETED')) {
    return { status: 400, body: { error: { message: 'Deleted objects cannot be requested', code: 100 } } };
  }
  if (path === '/act_42/insights') {
    return { body: { data: url.searchParams.get('level') === 'campaign' ? TOTALS : PLATFORM_ROWS } };
  }
  return path in PATHS ? { body: PATHS[path] } : { status: 400, body: { error: { message: `unknown path ${path}`, code: 803 } } };
}

/** Points the mocked outboundFetch at the account above; `override` answers first where it has something to say. */
export function answerAsMeta(fetch: jest.MockedFunction<typeof outboundFetch>, override?: Override): void {
  fetch.mockImplementation(async (_service, address) => {
    const url = new URL(String(address));
    const { status = 200, body } = override?.(url) ?? usual(url);
    return { ok: status < 400, status, headers: new Headers(), json: async () => body } as never;
  });
}
