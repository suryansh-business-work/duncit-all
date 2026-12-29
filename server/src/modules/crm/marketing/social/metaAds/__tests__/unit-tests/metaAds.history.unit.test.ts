import { withHistory } from '../../metaAds.history';
import type { MetaCampaignSnapshot } from '../../metaAds.types';

const ad = (ad_id: string, link_urls: string[]) => ({ ad_id, adset_id: 's', name: ad_id, adset_name: '', link_urls, platforms: [] });

const campaign = (over: Partial<MetaCampaignSnapshot> = {}): MetaCampaignSnapshot => ({
  campaign_id: 'c',
  name: 'Cricket',
  objective: 'OUTCOME_TRAFFIC',
  status: 'PAUSED',
  daily_budget: 200,
  lifetime_budget: null,
  budget_level: 'CAMPAIGN',
  created_time: new Date('2026-01-01'),
  start_time: new Date('2026-01-02'),
  stop_time: null,
  spend: 90,
  impressions: 500,
  reach: 400,
  clicks: 30,
  link_clicks: 20,
  results: 20,
  result_type: 'actions:link_click',
  cost_per_result: 4.5,
  instagram_spend: 90,
  facebook_spend: 0,
  other_spend: 0,
  targeted_places: ['Ghaziabad'],
  ads: [ad('a1', ['https://chat.whatsapp.com/x'])],
  ...over,
});

/** What Meta answers for a campaign whose figures it has dropped. */
const emptied = { spend: 0, impressions: 0, reach: 0, clicks: 0, link_clicks: 0, results: null, result_type: '', cost_per_result: null, instagram_spend: 0 };

it('takes a first read as it is', () => {
  const fresh = campaign();
  expect(withHistory(fresh, undefined)).toBe(fresh);
});

it('takes the new figures and settings of a campaign Meta still lists', () => {
  const fresh = campaign({ spend: 120, impressions: 700, daily_budget: null, targeted_places: [] });
  expect(withHistory(fresh, campaign())).toEqual(fresh);
});

it('keeps where an ad sent people after its creative is gone', () => {
  const merged = withHistory(campaign({ ads: [ad('a1', []), ad('a2', [])] }), campaign());
  expect(merged.ads.map((entry) => entry.link_urls)).toEqual([['https://chat.whatsapp.com/x'], []]);
});

it('keeps what a deleted campaign was set to, with the figures Meta still gives', () => {
  const fresh = campaign({ status: 'DELETED', spend: 95, daily_budget: null, budget_level: null, created_time: null, start_time: null, targeted_places: [] });
  expect(withHistory(fresh, campaign())).toMatchObject({
    status: 'DELETED',
    spend: 95,
    daily_budget: 200,
    budget_level: 'CAMPAIGN',
    created_time: new Date('2026-01-01'),
    start_time: new Date('2026-01-02'),
    targeted_places: ['Ghaziabad'],
  });
});

it('never turns spend that was read into nothing once Meta stops keeping it', () => {
  const merged = withHistory(campaign({ ...emptied, ads: [] }), campaign());
  expect(merged).toMatchObject({ spend: 90, impressions: 500, results: 20, cost_per_result: 4.5, instagram_spend: 90 });
  expect(merged.ads).toHaveLength(1);
});

it('leaves a campaign that never delivered at nothing', () => {
  const never = campaign({ ...emptied, ads: [] });
  expect(withHistory(never, never)).toEqual(never);
});
