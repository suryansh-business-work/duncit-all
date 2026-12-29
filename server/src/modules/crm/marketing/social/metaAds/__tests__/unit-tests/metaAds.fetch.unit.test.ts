import { outboundFetch } from '@utils/outboundFetch';
import { fetchAccount } from '../../metaAds.fetch';
import { linkUrlsIn } from '../../metaAds.links';
import { GROUP_INVITE, PLATFORM_ROWS, TOTALS, answerAsMeta } from '../fakeMeta';

jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

const fetch = outboundFetch as jest.MockedFunction<typeof outboundFetch>;
const config = { adAccountId: '42', token: 't', version: 'v26.0', dailyCap: 200 };
const asked = () => fetch.mock.calls.map((call) => new URL(String(call[1])));
const byId = async () => {
  const account = await fetchAccount(config);
  return { account, of: (id: string) => account.campaigns.find((campaign) => campaign.campaign_id === id)! };
};

it('reads every listed campaign, archived included, over its whole life', async () => {
  answerAsMeta(fetch);
  const { account } = await byId();
  expect(account).toMatchObject({ name: 'Duncit Ads', currency: 'INR' });
  expect(account.campaigns.map((campaign) => campaign.campaign_id)).toEqual(['c1', 'c2', 'c3']);

  const [campaigns] = asked().filter((url) => url.pathname.endsWith('/campaigns'));
  const listed = JSON.parse(campaigns.searchParams.get('effective_status')!);
  expect(listed).toContain('ARCHIVED');
  expect(listed).not.toContain('DELETED');
  const insights = asked().filter((url) => url.pathname.endsWith('/insights'));
  expect(insights.map((url) => url.searchParams.get('date_preset'))).toEqual(['maximum', 'maximum']);
  expect(insights[1].searchParams.get('breakdowns')).toBe('publisher_platform');
  // Only the figures can be asked for deleted ads, and only by the ad's status.
  for (const url of insights) {
    const [filter] = JSON.parse(url.searchParams.get('filtering')!);
    expect(filter).toMatchObject({ field: 'ad.effective_status', operator: 'IN' });
    expect(filter.value).toEqual(expect.arrayContaining(['ARCHIVED', 'DELETED']));
  }
});

it('keeps a deleted campaign, which only the figures still know', async () => {
  answerAsMeta(fetch, (url) => {
    if (url.searchParams.get('level') === 'campaign') {
      return { body: { data: [...TOTALS, { campaign_id: 'dead', campaign_name: 'Deleted cricket push', objective: 'OUTCOME_TRAFFIC', spend: '75' }] } };
    }
    const row = { campaign_id: 'dead', ad_id: 'd1', ad_name: 'Old reel', publisher_platform: 'instagram', spend: '75' };
    return url.searchParams.get('level') === 'ad' ? { body: { data: [...PLATFORM_ROWS, row] } } : undefined;
  });
  const { of } = await byId();
  expect(of('dead')).toMatchObject({
    name: 'Deleted cricket push',
    objective: 'OUTCOME_TRAFFIC',
    status: 'DELETED',
    spend: 75,
    instagram_spend: 75,
    daily_budget: null,
    ads: [expect.objectContaining({ ad_id: 'd1', link_urls: [] })],
  });
});

it('keeps actual spend, split by platform, apart from the budget', async () => {
  answerAsMeta(fetch);
  const { of } = await byId();
  expect(of('c1')).toMatchObject({
    status: 'ACTIVE',
    daily_budget: 200,
    lifetime_budget: null,
    budget_level: 'CAMPAIGN',
    spend: 120.5,
    instagram_spend: 100.5,
    facebook_spend: 15,
    other_spend: 5,
    impressions: 1000,
    reach: 800,
    clicks: 60,
    link_clicks: 40,
    results: 40,
    result_type: 'actions:link_click',
    cost_per_result: 3.01,
    targeted_places: ['Ghaziabad', 'Raj Nagar Extension', 'IN'],
    start_time: new Date('2026-12-27T00:30:00Z'),
    stop_time: null,
  });
  expect(of('c1').ads[0]).toMatchObject({ ad_id: 'a1', adset_name: 'Ghaziabad 18-40', link_urls: [GROUP_INVITE] });
});

it('adds up ad set budgets that are still live, and works out a cost Meta does not state', async () => {
  answerAsMeta(fetch);
  const { of } = await byId();
  expect(of('c2')).toMatchObject({ daily_budget: null, lifetime_budget: 750, budget_level: 'AD_SET', results: 4, result_type: '', cost_per_result: 12.5 });
  // The ad Meta no longer lists still carries its spend.
  expect(of('c2').ads.map((ad) => [ad.ad_id, ad.name, ad.platforms[0].spend])).toEqual([
    ['a2', 'Pod poster', 30],
    ['gone', 'Deleted reel', 20],
  ]);
});

it('says nothing was spent and no result is known for a campaign with no figures', async () => {
  answerAsMeta(fetch);
  const { of } = await byId();
  expect(of('c3')).toMatchObject({
    name: 'Old Badminton',
    objective: '',
    daily_budget: null,
    lifetime_budget: null,
    budget_level: null,
    spend: 0,
    reach: 0,
    results: null,
    result_type: '',
    cost_per_result: null,
    created_time: null,
  });
});

it('has no cost per result when there were no results', async () => {
  answerAsMeta(fetch, (url) =>
    url.searchParams.get('level') === 'campaign' ? { body: { data: [{ ...TOTALS[1], results: [{ values: [{ value: '0' }] }] }] } } : undefined
  );
  const { of } = await byId();
  expect(of('c2')).toMatchObject({ results: 0, cost_per_result: null });
});

it('still reads the spend where the API version has no results fields', async () => {
  answerAsMeta(fetch, (url) => {
    const fields = url.searchParams.get('fields') ?? '';
    if (fields.includes('cost_per_result')) return { status: 400, body: { error: { message: 'Invalid parameter', code: 100 } } };
    return url.searchParams.get('level') === 'campaign' ? { body: { data: [{ campaign_id: 'c1', spend: '7' }] } } : undefined;
  });
  const { of } = await byId();
  expect(of('c1')).toMatchObject({ spend: 7, results: null });
});

it('fails the whole read on any other refusal', async () => {
  answerAsMeta(fetch, (url) =>
    url.searchParams.get('level') === 'campaign' ? { status: 400, body: { error: { message: 'token expired', code: 190 } } } : undefined
  );
  await expect(fetchAccount(config)).rejects.toThrow('token expired');
});

it('reads an account and a campaign Meta gives no names for', async () => {
  answerAsMeta(fetch, (url) => {
    if (url.pathname.endsWith('/act_42')) return { body: {} };
    if (url.pathname.endsWith('/insights')) return { body: { data: [] } };
    return url.pathname.endsWith('/campaigns') ? { body: { data: [{ id: 'c9' }] } } : undefined;
  });
  const account = await fetchAccount(config);
  expect(account).toMatchObject({ name: '', currency: '' });
  expect(account.campaigns).toEqual([expect.objectContaining({ campaign_id: 'c9', name: '', status: '', ads: [], targeted_places: [] })]);
});

it('reads rows that leave their optional fields out', async () => {
  answerAsMeta(fetch, (url) => {
    if (url.pathname.endsWith('/campaigns')) return { body: { data: [{ id: 'c7' }] } };
    // An ad set with no status is still a live one.
    if (url.pathname.endsWith('/adsets')) {
      return { body: { data: [{ id: 's7', campaign_id: 'c7', daily_budget: '1500', targeting: { geo_locations: { cities: [null] } } }] } };
    }
    if (url.pathname.endsWith('/ads')) return { body: { data: [] } };
    if (url.searchParams.get('level') === 'ad') return { body: { data: [{ campaign_id: 'c7', ad_id: 'a7' }] } };
    return url.pathname.endsWith('/insights') ? { body: { data: [] } } : undefined;
  });
  const { of } = await byId();
  expect(of('c7')).toMatchObject({ daily_budget: 15, budget_level: 'AD_SET', targeted_places: [] });
  expect(of('c7').ads).toEqual([
    { ad_id: 'a7', adset_id: '', name: '', adset_name: '', link_urls: [], platforms: [{ platform: '', spend: 0, impressions: 0, clicks: 0, link_clicks: 0 }] },
  ]);
});

it('finds addresses in any field of a creative, without the punctuation after them', () => {
  expect(
    linkUrlsIn({ body: 'See https://duncit.com/a, or (https://duncit.com/b)!', call_to_action: { value: { link: 'https://duncit.com/a' } }, n: 4, x: null, cta: 'LEARN_MORE' })
  ).toEqual(['https://duncit.com/a', 'https://duncit.com/b']);
  expect(linkUrlsIn(undefined)).toEqual([]);
});
