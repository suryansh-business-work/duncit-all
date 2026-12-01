/** X's figures: the public ones, the private ones for thirty days, and who followed because of a post. */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { SOCIAL_METRICS } from '../../insights/insight.types';
import { xInsights } from '../../insights/x.insights';
import { NOW, account, answer, header, hoursAgo, network, of, paths, post, query, refuse, silence, unexplained } from '../fakeNetwork';

const GRANTED = ['tweet.read', 'users.read'];
const profile = (scopes: readonly string[] = GRANTED) => account('X', scopes);
const read = (posts: Parameters<typeof xInsights.readPostInsights>[1], open = profile()) => xInsights.readPostInsights(open, posts, NOW);
const old = (id: string) => post(id, { published_at: hoursAgo(24 * 31) });

const public_metrics = { impression_count: 900, like_count: 20, reply_count: 4, bookmark_count: 3, retweet_count: 5, quote_count: 1 };
const non_public_metrics = { url_link_clicks: 37, user_profile_clicks: 12, engagements: 80 };
const creditsGone = { title: 'CreditsDepleted', detail: 'Your enrolled account does not have any credits to fulfill this request.' };
const planTooSmall = { title: 'Client Forbidden', detail: 'When authenticating requests you must use keys from a developer App that is attached to a Project.' };

beforeEach(() => network.mockReset());

describe('a recent post', () => {
  it('reads the public and the private figures together, and who followed', async () => {
    answer({ data: [{ id: '1801', public_metrics, non_public_metrics }] });
    answer({ data: [{ id: '1801', follows: 2 }] });
    const { figures, gaps } = of(await read([post('1801')]), '1801');
    expect(paths()).toEqual(['/2/tweets', '/2/tweets/analytics']);
    expect(query(0)).toEqual({ ids: '1801', 'tweet.fields': 'public_metrics,non_public_metrics' });
    expect(query(1)).toEqual({ ids: '1801', start_time: hoursAgo(5).toISOString(), end_time: NOW.toISOString(), granularity: 'total', 'analytics.fields': 'id,follows,timestamped_metrics' });
    expect(header(0, 'Authorization')).toBe('Bearer tok');
    expect(figures).toEqual({ views: 900, likes: 20, comments: 4, shares: 6, saves: 3, engagement: 33, link_clicks: 37, profile_visits: 12, follows: 2 });
    expect(gaps).toMatchObject({ reach: 'NOT_SUPPORTED', watch_time_s: 'NOT_SUPPORTED', post_clicks: 'NOT_SUPPORTED' });
  });

  it('reads follows out of either shape X answers in, and waits for what is not there', async () => {
    answer({ data: [{ id: '1801' }, { id: '1802', public_metrics, non_public_metrics: {} }, {}] });
    answer({ data: [{ id: '1801', timestamped_metrics: [{ metrics: { follows: 4 } }] }, { id: '1802' }, {}] });
    const readings = await read([post('1801'), post('1802')]);
    expect(of(readings, '1801')).toMatchObject({ figures: { follows: 4 }, gaps: { views: 'NOT_YET', shares: 'NOT_YET', link_clicks: 'NOT_YET' } });
    expect(of(readings, '1802').gaps).toMatchObject({ link_clicks: 'NOT_YET', follows: 'NOT_YET' });
  });

  it('keeps the public figures when X refuses the private ones', async () => {
    refuse(403, planTooSmall);
    answer({ data: [{ id: '1801', public_metrics }] });
    refuse(402, creditsGone);
    const { figures, gaps } = of(await read([post('1801')]), '1801');
    expect(query(1)['tweet.fields']).toBe('public_metrics');
    expect(figures).toMatchObject({ views: 900, likes: 20 });
    expect(gaps).toMatchObject({ link_clicks: 'ACCESS_LEVEL', profile_visits: 'ACCESS_LEVEL', follows: 'ACCESS_LEVEL' });
  });

  it.each([
    ['RATE_LIMITED', 429, { title: 'Too Many Requests', detail: 'Too Many Requests' }],
    ['RECONNECT', 401, { title: 'Unauthorized', detail: 'Unauthorized' }],
  ])('does not ask again when it is %s', async (gap, status, body) => {
    refuse(status, body);
    const reading = of(await read([post('1801')]), '1801');
    expect(network).toHaveBeenCalledTimes(1);
    expect(reading).toMatchObject({ figures: {}, gaps: { views: gap, follows: gap } });
    expect(unexplained(reading, SOCIAL_METRICS)).toEqual([]);
  });

  it('asks for no private figures without the permission', async () => {
    answer({ data: [{ id: '1801', public_metrics }] });
    refuse(403, { detail: 'Missing scope' });
    const { gaps } = of(await read([post('1801')], profile(['users.read'])), '1801');
    expect(query(0)['tweet.fields']).toBe('public_metrics');
    expect(gaps).toMatchObject({ link_clicks: 'MISSING_PERMISSION', follows: 'MISSING_PERMISSION' });
  });

  it('says a deleted post is gone, and has nothing more to ask about it', async () => {
    answer({ errors: [{ resource_id: '1801', title: 'Not Found Error' }] });
    const reading = of(await read([post('1801')]), '1801');
    expect(network).toHaveBeenCalledTimes(1);
    expect(reading.gaps).toMatchObject({ views: 'POST_NOT_FOUND', follows: 'POST_NOT_FOUND' });
  });
});

describe('an older post', () => {
  it('has its public figures, and private ones X has let go of', async () => {
    answer({ data: [{ id: '1700', public_metrics }] });
    answer({});
    const { figures, gaps } = of(await read([old('1700')]), '1700');
    expect(query(0)['tweet.fields']).toBe('public_metrics');
    expect(figures.views).toBe(900);
    expect(gaps).toMatchObject({ link_clicks: 'TOO_OLD', profile_visits: 'TOO_OLD', follows: 'NOT_YET' });
  });

  it('is asked about apart from the recent ones', async () => {
    answer({ data: [{ id: '1801', public_metrics, non_public_metrics }] });
    silence();
    answer({ data: [{ id: '1801', follows: 0 }] });
    const readings = await read([post('1801'), old('1700'), post('not a post')]);
    expect(of(readings, '1801').figures).toMatchObject({ link_clicks: 37, follows: 0 });
    expect(of(readings, '1700').gaps.views).toBe('UNAVAILABLE');
    expect(of(readings, 'not a post').gaps.views).toBe('NO_POST_ID');
    expect(query(2).ids).toBe('1801');
    for (const reading of readings.values()) expect(unexplained(reading, SOCIAL_METRICS)).toEqual([]);
  });
});

it('names a hundred posts at a time', async () => {
  const posts = Array.from({ length: 101 }, (_one, index) => post(String(5000 + index)));
  answer({ data: posts.slice(0, 100).map(({ external_id }) => ({ id: external_id, public_metrics, non_public_metrics })) });
  answer({ data: [{ id: '5100', public_metrics, non_public_metrics }] });
  answer({ data: [] });
  answer({ data: [{ id: '5100', follows: 1 }] });
  const readings = await read(posts);
  expect(network).toHaveBeenCalledTimes(4);
  expect(query(0).ids.split(',')).toHaveLength(100);
  expect(query(3).ids).toBe('5100');
  expect(of(readings, '5100').figures.follows).toBe(1);
  expect(of(readings, '5000').gaps.follows).toBe('NOT_YET');
});

it('has nothing to say of a profile’s days', async () => {
  const readings = await xInsights.readAccountInsights(profile(), [{ key: '2026-11-29', start: NOW, end: NOW }]);
  expect(network).not.toHaveBeenCalled();
  expect(of(readings, '2026-11-29')).toMatchObject({ figures: {}, gaps: { views: 'NOT_SUPPORTED', follows: 'NOT_SUPPORTED' } });
});

describe('looking for a post', () => {
  it('asks for all of them at once, and takes the ones X leaves out for gone', async () => {
    answer({ data: [{ id: '11' }, {}], errors: [{ resource_id: '22', type: 'https://api.twitter.com/2/problems/resource-not-found' }] });
    const found = await xInsights.lookUp(profile(), [post('11'), post('not-an-id'), post('22')]);
    expect(network).toHaveBeenCalledTimes(1);
    expect(query(0)).toEqual({ ids: '11,22' });
    expect([...found]).toEqual([['11', 'THERE'], ['22', 'GONE']]);
  });

  it('takes none for there when X has none of them', async () => {
    answer({ errors: [{ resource_id: '11' }] });
    expect([...(await xInsights.lookUp(profile(), [post('11')]))]).toEqual([['11', 'GONE']]);
  });

  it('does not know of any when X refuses', async () => {
    refuse(402, creditsGone);
    expect([...(await xInsights.lookUp(profile(), [post('11'), post('22')]))]).toEqual([['11', 'UNKNOWN'], ['22', 'UNKNOWN']]);
  });
});
