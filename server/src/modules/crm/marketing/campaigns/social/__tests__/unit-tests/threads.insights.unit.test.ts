/** Threads' insights: a post's, and a profile's by the day. */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { SOCIAL_METRICS } from '../../insights/insight.types';
import { threadsInsights } from '../../insights/threads.insights';
import { NOW, account, answer, asked, metaError, metric, network, of, paths, post, query, refuse, silence, unexplained } from '../fakeNetwork';

const GRANTED = ['threads_basic', 'threads_manage_insights'];
const profile = (scopes: readonly string[] = GRANTED) => account('THREADS', scopes);
const read = (posts: Parameters<typeof threadsInsights.readPostInsights>[1], open = profile()) => threadsInsights.readPostInsights(open, posts, NOW);

beforeEach(() => network.mockReset());

describe('a post', () => {
  it('reads what it is counted by, passing it on being one figure', async () => {
    answer({ data: [metric('views', 700), metric('likes', 21), metric('replies', 5), metric('reposts', 3), metric('quotes', 1), metric('shares', 2)] });
    const { figures, gaps } = of(await read([post('77')]), '77');
    expect(asked()[0].origin).toBe('https://graph.threads.net');
    expect(paths()).toEqual(['/v23.0/77/insights']);
    expect(query(0)).toEqual({ metric: 'views,likes,replies,reposts,quotes,shares', access_token: 'tok' });
    expect(figures).toEqual({ views: 700, likes: 21, comments: 5, shares: 6, engagement: 32 });
    expect(gaps).toMatchObject({ reach: 'NOT_SUPPORTED', saves: 'NOT_SUPPORTED', link_clicks: 'NOT_SUPPORTED', follows: 'NOT_SUPPORTED' });
  });

  it('makes no zero of a failed call, unlike the account’s sync', async () => {
    refuse(500, metaError(2, 'temporary'));
    silence();
    answer({ data: [] });
    const readings = await read([post('77'), post('78'), post('79')]);
    expect(of(readings, '77')).toMatchObject({ figures: {}, gaps: { views: 'UNAVAILABLE', likes: 'UNAVAILABLE' } });
    expect(of(readings, '78').gaps.likes).toBe('UNAVAILABLE');
    expect(of(readings, '79').gaps).toMatchObject({ likes: 'NOT_YET', shares: 'NOT_YET', engagement: 'NOT_YET' });
    for (const reading of readings.values()) expect(unexplained(reading, SOCIAL_METRICS)).toEqual([]);
  });

  it('asks nothing without the permission, and nothing about a post it cannot name', async () => {
    const readings = await read([post('77'), post('x')], profile(['threads_basic']));
    expect(network).not.toHaveBeenCalled();
    expect(of(readings, '77').gaps.likes).toBe('MISSING_PERMISSION');
    expect(of(readings, 'x').gaps.likes).toBe('NO_POST_ID');
  });

  it('stops when Threads says it is asked too often', async () => {
    refuse(429, metaError(4));
    const readings = await read([post('77'), post('78')]);
    expect(network).toHaveBeenCalledTimes(1);
    expect(of(readings, '78').gaps.views).toBe('RATE_LIMITED');
  });
});

describe('the profile by the day', () => {
  const day = { key: '2026-11-29', start: new Date('2026-11-28T18:30:00Z'), end: new Date('2026-11-29T18:30:00Z') };

  it('reads who opened it, what they did, and every link tapped, whatever they were about', async () => {
    answer({
      data: [
        { name: 'views', values: [{ value: 12 }, { value: 5 }] },
        { name: 'likes', total_value: { value: 9 } },
        { name: 'replies', total_value: { value: 1 } },
        { name: 'clicks', link_total_values: [{ value: 4, link_url: 'https://duncit.com/a' }, { value: 2, link_url: 'https://x.in' }] },
      ],
    });
    const readings = await threadsInsights.readAccountInsights(profile(), [day]);
    expect(paths()).toEqual(['/v23.0/9001/threads_insights']);
    expect(query(0)).toMatchObject({ metric: 'views,likes,replies,reposts,quotes,clicks', since: String(day.start.getTime() / 1000), until: String(day.end.getTime() / 1000) });
    expect(of(readings, '2026-11-29').figures).toEqual({ profile_visits: 17, engagement: 10, link_clicks: 6 });
    expect(of(readings, '2026-11-29').gaps).toMatchObject({ views: 'NOT_SUPPORTED', reach: 'NOT_SUPPORTED', follows: 'NOT_SUPPORTED' });
  });

  it('says what it lacks', async () => {
    expect(of(await threadsInsights.readAccountInsights(profile(['threads_basic']), [day]), '2026-11-29').gaps).toMatchObject({ profile_visits: 'MISSING_PERMISSION', engagement: 'MISSING_PERMISSION' });
  });
});

describe('looking for a post', () => {
  it('asks for each by its id, and tells there from gone', async () => {
    answer({ id: '111' });
    refuse(400, metaError(100, 'Unsupported get request', { error_subcode: 33 }));
    const found = await threadsInsights.lookUp(profile(), [post('111'), post('not-an-id'), post('112')]);
    expect(asked().map((url) => url.host)).toEqual(['graph.threads.net', 'graph.threads.net']);
    expect(paths().map((path) => path.split('/').pop())).toEqual(['111', '112']);
    expect(query(0)).toEqual({ fields: 'id', access_token: 'tok' });
    expect([...found]).toEqual([['111', 'THERE'], ['112', 'GONE']]);
  });
});
