/** Adding up what the networks gave, and saying why something is not there. */
import { SOCIAL_CHANNELS } from '../../../campaign.types';
import { METRIC_GAPS, SOCIAL_METRICS, type Figures, type Gaps } from '../../insights/insight.types';
import { NETWORK, addUp, engagementRate, figuresView, foremost, newer, whyMissing } from '../../social.figures';

const post = (figures: Figures, gaps: Gaps = {}) => ({ figures, gaps });

describe('addUp', () => {
  it('adds what is known, and a figure nobody gave is missing and never a zero', () => {
    const { figures, gaps } = addUp([post({ views: 100, likes: 0 }, { reach: 'NOT_YET' }), post({ views: 50 }, { likes: 'RATE_LIMITED', reach: 'MISSING_PERMISSION' })]);
    expect(figures).toEqual({ views: 150, likes: 0 });
    // Of two reasons, the one somebody can do something about.
    expect(gaps.reach).toBe('MISSING_PERMISSION');
    expect(gaps.saves).toBe('NOT_YET');
    expect(gaps.likes).toBeUndefined();
  });

  it('says nothing at all of no posts', () => expect(addUp([])).toEqual({ figures: {}, gaps: {} }));

  it('weighs the average watch by how often each was played', () => {
    const watched = [post({ avg_watch_s: 10, video_views: 900 }), post({ avg_watch_s: 20, views: 100 }), post({ views: 5000 })];
    expect(addUp(watched).figures.avg_watch_s).toBe(11);
    expect(addUp([post({ avg_watch_s: 4 }), post({ avg_watch_s: 6 })]).figures.avg_watch_s).toBe(5);
    expect(addUp([post({ avg_watch_s: 4, video_views: 0 })]).gaps.avg_watch_s).toBe('NOT_YET');
  });

  it('keeps a watch time to a tenth of a second', () => expect(addUp([post({ watch_time_s: 1.24 }), post({ watch_time_s: 1.14 })]).figures.watch_time_s).toBeCloseTo(2.4, 5));
});

describe('foremost', () => {
  it('speaks of what somebody can settle before what settles itself, and of NOT_YET when there is no reason', () => {
    expect(foremost(['NOT_SUPPORTED', 'RECONNECT', 'NOT_YET'])).toBe('RECONNECT');
    expect(foremost(['NOT_SUPPORTED', null, undefined])).toBe('NOT_SUPPORTED');
    expect(foremost([])).toBe('NOT_YET');
  });

  it('knows every reason there is', () => {
    for (const gap of METRIC_GAPS) expect(foremost([gap])).toBe(gap);
  });
});

describe('newer', () => {
  it('lays a newer reading over an older one, and keeps what a network no longer tells', () => {
    const old = { figures: { likes: 4, link_clicks: 12 }, gaps: { reach: 'NOT_YET' as const } };
    const read = { figures: { likes: 6, reach: 90 }, gaps: { link_clicks: 'TOO_OLD' as const, saves: 'NOT_SUPPORTED' as const } };
    expect(newer(old, read)).toEqual({ figures: { likes: 6, link_clicks: 12, reach: 90 }, gaps: { saves: 'NOT_SUPPORTED' } });
  });
});

describe('engagementRate', () => {
  it('is of the reach, else of the views, and unknown without either', () => {
    expect(engagementRate({ engagement: 25, reach: 500, views: 9000 })).toBe(5);
    expect(engagementRate({ engagement: 25, views: 1000 })).toBe(2.5);
    expect(engagementRate({ engagement: 25 })).toBeNull();
    expect(engagementRate({ engagement: 25, reach: 0 })).toBeNull();
    expect(engagementRate({ reach: 500 })).toBeNull();
  });
});

describe('whyMissing', () => {
  it('says why, and what to do, for every reason on every network', () => {
    for (const channel of SOCIAL_CHANNELS) for (const gap of METRIC_GAPS) expect(whyMissing(channel, gap).length).toBeGreaterThan(20);
  });

  it('names the permission, the API and the network it is about', () => {
    expect(whyMissing('FACEBOOK', 'MISSING_PERMISSION')).toContain('read_insights');
    expect(whyMissing('LINKEDIN', 'MISSING_PERMISSION')).toContain('rw_organization_admin');
    expect(whyMissing('YOUTUBE', 'API_NOT_ENABLED')).toContain('YouTube Analytics API');
    expect(whyMissing('X', 'API_NOT_ENABLED')).toContain(NETWORK.X);
    expect(whyMissing('X', 'ACCESS_LEVEL')).toContain('plan on X');
  });
});

describe('figuresView', () => {
  it('shows each metric with its value or its reason, and how many posts it was read from', () => {
    const posts = [post({ views: 10, likes: 1 }), post({ views: 5 }, { likes: 'RATE_LIMITED' })];
    const shown = figuresView('INSTAGRAM', 'post', { figures: { views: 15, likes: 1 }, gaps: { reach: 'MISSING_PERMISSION' } }, posts);
    expect(shown.filter((one) => ['VIEWS', 'LIKES', 'REACH'].includes(one.metric))).toEqual([
      { metric: 'VIEWS', value: 15, gap: null, why: '', posts: 2 },
      { metric: 'REACH', value: null, gap: 'MISSING_PERMISSION', why: whyMissing('INSTAGRAM', 'MISSING_PERMISSION'), posts: 0 },
      { metric: 'LIKES', value: 1, gap: null, why: '', posts: 1 },
    ]);
  });

  it('names every metric as the API does, of a post and of an account', () => {
    const nothing = { figures: {}, gaps: {} };
    expect(figuresView('X', 'post', nothing, []).map((one) => one.metric)).toEqual(SOCIAL_METRICS.map((metric) => metric.toUpperCase()));
    expect(figuresView('X', 'account', nothing, []).map((one) => one.metric)).toEqual(['VIEWS', 'REACH', 'ENGAGEMENT', 'PROFILE_VISITS', 'LINK_CLICKS', 'FOLLOWS']);
  });

  it('waits for what a network will tell, and not for what it never counts', () => {
    const gapOf = (channel: 'X' | 'YOUTUBE', of: 'post' | 'account', metric: string) => figuresView(channel, of, { figures: {}, gaps: {} }, []).find((one) => one.metric === metric)?.gap;
    expect([gapOf('X', 'post', 'VIEWS'), gapOf('X', 'post', 'REACH')]).toEqual(['NOT_YET', 'NOT_SUPPORTED']);
    expect([gapOf('YOUTUBE', 'account', 'VIEWS'), gapOf('X', 'account', 'VIEWS')]).toEqual(['NOT_YET', 'NOT_SUPPORTED']);
  });
});
