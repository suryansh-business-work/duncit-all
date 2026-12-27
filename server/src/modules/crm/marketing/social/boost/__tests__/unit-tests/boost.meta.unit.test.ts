import { graphDelete, graphGet, graphPost } from '../../../providers/meta';
import { adAccountCurrency, createPausedAd, minorUnits, pauseAd, readAd, searchCities, startAd, type AdPlan } from '../../boost.meta';

jest.mock('../../../providers/meta', () => ({ graphGet: jest.fn(), graphPost: jest.fn(), graphDelete: jest.fn() }));

const get = graphGet as jest.Mock;
const post = graphPost as jest.Mock;
const del = graphDelete as jest.Mock;
const config = { adAccountId: '42', token: 't0k', version: 'v26.0', dailyCap: 200 };

const plan = (over: Partial<AdPlan> = {}): AdPlan => ({
  name: 'Duncit boost b1',
  goal: 'REACH',
  page_id: 'page1',
  instagram_user_id: 'ig1',
  media_id: 'm1',
  link_url: '',
  daily_budget: 150,
  currency: 'INR',
  cities: [{ key: '1017', name: 'Ghaziabad', region: 'Uttar Pradesh' }],
  age_min: 18,
  age_max: 40,
  start: new Date('2026-12-27T00:00:00.000Z'),
  end: new Date('2026-12-30T00:00:00.000Z'),
  ...over,
});

const sent = (path: string) => post.mock.calls.find((call) => call[1] === path)?.[3];

beforeEach(() => {
  post.mockImplementation((_v, path: string) => Promise.resolve({ id: `${path.split('/').pop()}-id` }));
  del.mockResolvedValue({ success: true });
});

it('counts rupees in paise and yen whole', () => {
  expect(minorUnits(150, 'INR')).toBe(15000);
  expect(minorUnits(150, 'JPY')).toBe(150);
});

it('reads the ad account’s currency, and none when Meta says none', async () => {
  get.mockResolvedValueOnce({ currency: 'INR' }).mockResolvedValueOnce({});
  await expect(adAccountCurrency(config)).resolves.toBe('INR');
  expect(get).toHaveBeenCalledWith('v26.0', '/act_42', 't0k', { fields: 'currency' });
  await expect(adAccountCurrency(config)).resolves.toBe('');
});

it('searches Meta’s cities', async () => {
  get.mockResolvedValueOnce({ data: [{ key: 1017, name: 'Ghaziabad', region: 'Uttar Pradesh' }, { key: '2' }] }).mockResolvedValueOnce({});
  await expect(searchCities(config, 'Ghazi')).resolves.toEqual([
    { key: '1017', name: 'Ghaziabad', region: 'Uttar Pradesh' },
    { key: '2', name: '', region: '' },
  ]);
  expect(get.mock.calls[0][3]).toMatchObject({ type: 'adgeolocation', location_types: '["city"]', q: 'Ghazi' });
  await expect(searchCities(config, 'zz')).resolves.toEqual([]);
});

describe('making the ad', () => {
  it('gives Meta one budget for the whole run when there is one, and never both', async () => {
    await createPausedAd(config, plan({ total_budget: 500 }));
    expect(sent('/act_42/adsets')).toMatchObject({ lifetime_budget: '50000' });
    expect(sent('/act_42/adsets')).not.toHaveProperty('daily_budget');
  });

  it('makes a paused reach ad limited to Instagram, the cities and ages', async () => {
    await expect(createPausedAd(config, plan())).resolves.toEqual({ campaign_id: 'campaigns-id', adset_id: 'adsets-id', ad_id: 'ads-id' });
    expect(sent('/act_42/campaigns')).toMatchObject({ objective: 'OUTCOME_AWARENESS', status: 'PAUSED', special_ad_categories: '[]' });
    const adset = sent('/act_42/adsets');
    expect(adset).toMatchObject({ campaign_id: 'campaigns-id', daily_budget: '15000', optimization_goal: 'REACH', status: 'PAUSED' });
    expect(JSON.parse(adset.promoted_object)).toEqual({ page_id: 'page1' });
    expect(adset).not.toHaveProperty('destination_type');
    expect(JSON.parse(adset.targeting)).toEqual({
      geo_locations: { cities: [{ key: '1017' }] },
      age_min: 18,
      age_max: 40,
      publisher_platforms: ['instagram'],
      targeting_automation: { advantage_audience: 0 },
    });
    expect(sent('/act_42/adcreatives')).toEqual({
      name: 'Duncit boost b1',
      object_id: 'page1',
      instagram_user_id: 'ig1',
      source_instagram_media_id: 'm1',
    });
    expect(sent('/act_42/ads')).toMatchObject({ adset_id: 'adsets-id', status: 'PAUSED', creative: '{"creative_id":"adcreatives-id"}' });
    expect(del).not.toHaveBeenCalled();
  });

  it('sends visitors to the link for a traffic ad', async () => {
    await createPausedAd(config, plan({ goal: 'TRAFFIC', link_url: 'https://earnwith.duncit.com' }));
    expect(sent('/act_42/campaigns').objective).toBe('OUTCOME_TRAFFIC');
    expect(sent('/act_42/adsets')).toMatchObject({ optimization_goal: 'LINK_CLICKS', destination_type: 'WEBSITE' });
    expect(JSON.parse(sent('/act_42/adcreatives').call_to_action)).toEqual({ type: 'LEARN_MORE', value: { link: 'https://earnwith.duncit.com' } });
  });

  it('takes the campaign back out when a later step is refused, and reports that refusal', async () => {
    post.mockImplementation((_v, path: string) =>
      path.endsWith('/adcreatives') ? Promise.reject(new Error('post cannot be promoted')) : Promise.resolve({ id: 'c1' })
    );
    del.mockRejectedValue(new Error('cannot delete'));
    await expect(createPausedAd(config, plan())).rejects.toThrow('post cannot be promoted');
    expect(del).toHaveBeenCalledWith('v26.0', '/c1', 't0k');
  });
});

it('switches on the ad and ad set before the campaign, with the new end', async () => {
  await startAd(config, { campaign_id: 'c', adset_id: 's', ad_id: 'a' }, new Date('2026-12-31T00:00:00.000Z'));
  expect(post.mock.calls.map((call) => [call[1], call[3]])).toEqual([
    ['/a', { status: 'ACTIVE' }],
    ['/s', { status: 'ACTIVE', end_time: '2026-12-31T00:00:00.000Z' }],
    ['/c', { status: 'ACTIVE' }],
  ]);
});

it('pauses at the campaign', async () => {
  await pauseAd(config, 'c');
  expect(post).toHaveBeenCalledWith('v26.0', '/c', 't0k', { status: 'PAUSED' });
});

describe('reading how the ad did', () => {
  const ids = { campaign_id: 'c', adset_id: 's', ad_id: 'a' };

  it('turns Meta’s strings into figures and segments', async () => {
    get.mockImplementation((_v, path: string, _t, params: Record<string, string>) => {
      if (path === '/a') {
        return Promise.resolve({ effective_status: 'ACTIVE', ad_review_feedback: { global: { a: 'One.', b: 'Two.' } } });
      }
      if (params.breakdowns === 'age,gender') return Promise.resolve({ data: [{ age: '18-24', gender: 'male', spend: '10', impressions: '300' }] });
      if (params.breakdowns) return Promise.resolve({ data: [{ platform_position: 'feed', reach: '200' }, {}] });
      return Promise.resolve({ data: [{ spend: '55.5', impressions: '1200', reach: '900', inline_link_clicks: '7', frequency: '1.33' }] });
    });
    const reading = await readAd(config, ids);
    expect(reading).toMatchObject({
      delivery_status: 'ACTIVE',
      review_feedback: 'One. Two.',
      metrics: { spend: 55.5, impressions: 1200, reach: 900, link_clicks: 7, frequency: 1.33 },
    });
    expect(reading.segments).toEqual([
      { kind: 'AUDIENCE', label: '18-24 male', spend: 10, impressions: 300, reach: 0, link_clicks: 0 },
      { kind: 'PLACEMENT', label: 'feed', spend: 0, impressions: 0, reach: 200, link_clicks: 0 },
      { kind: 'PLACEMENT', label: '', spend: 0, impressions: 0, reach: 0, link_clicks: 0 },
    ]);
  });

  it('is all zeroes before the ad has run', async () => {
    get.mockImplementation((_v, path: string, _t, params: Record<string, string>) =>
      Promise.resolve(params.breakdowns === 'age,gender' ? { data: [{}] } : {})
    );
    const reading = await readAd(config, ids);
    expect(reading).toEqual({
      delivery_status: '',
      review_feedback: '',
      metrics: { spend: 0, impressions: 0, reach: 0, link_clicks: 0, frequency: 0 },
      segments: [{ kind: 'AUDIENCE', label: '', spend: 0, impressions: 0, reach: 0, link_clicks: 0 }],
    });
  });
});
