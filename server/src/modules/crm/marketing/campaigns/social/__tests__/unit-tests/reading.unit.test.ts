/**
 * Writing down what a network said. The rules every provider leans on: a figure
 * nobody gave is never a zero, each has a reason, a refusal is read for what it
 * is, and one that is the whole account's stops the asking.
 */
import { GraphQLError } from 'graphql';
import { SocialApiError } from '../../../../social/providers/http';
import { SOCIAL_METRICS, type MetricGap, type Reading } from '../../insights/insight.types';
import { allowed, blank, gapOf, inTurn, lookEach, metricsOf, missing, numberIn, orGap, put, whole } from '../../insights/reading';
import { post, unexplained } from '../fakeNetwork';

const meta = (code: number, message = 'refused', subcode?: number, status = 400) => new SocialApiError('Facebook', status, message, code === 190, { code, subcode });
const plain = (status: number, message: string) => new SocialApiError('YouTube', status, message, status === 401);

describe('numberIn', () => {
  it.each([
    [12, 12],
    [0, 0],
    ['34', 34],
    [' 5 ', 5],
    ['', null],
    ['  ', null],
    ['many', null],
    [Number.NaN, null],
    [Number.POSITIVE_INFINITY, null],
    [null, null],
    [undefined, null],
    [{ value: 1 }, null],
    [true, null],
  ])('%p reads as %p', (value, expected) => expect(numberIn(value)).toBe(expected));

  it('turns what is not a number into a reason, NOT_YET unless told otherwise', () => {
    expect(orGap(0)).toBe(0);
    expect(orGap(undefined)).toBe('NOT_YET');
    expect(orGap(undefined, 'TOO_OLD')).toBe('TOO_OLD');
  });
});

describe('put', () => {
  it('keeps a figure or a reason, and a figure takes the reason away', () => {
    const reading = blank();
    put(reading, 'likes', 'NOT_YET');
    put(reading, 'comments', 0);
    expect(reading).toEqual({ figures: { comments: 0 }, gaps: { likes: 'NOT_YET' } });
    put(reading, 'likes', 4);
    expect(reading).toEqual({ figures: { comments: 0, likes: 4 }, gaps: {} });
  });
});

describe('whole', () => {
  it('gives every metric a figure or a reason', () => {
    const reading = whole({ figures: { views: 10 }, gaps: { reach: 'MISSING_PERMISSION' } }, ['views', 'reach', 'likes']);
    expect(unexplained(reading, SOCIAL_METRICS)).toEqual([]);
    expect(reading.gaps).toMatchObject({ reach: 'MISSING_PERMISSION', likes: 'NOT_YET', saves: 'NOT_SUPPORTED' });
  });

  it('adds engagement up from what is known, in place of a reason', () => {
    const reading = whole({ figures: { likes: 3, comments: 2, shares: 0 }, gaps: { engagement: 'MISSING_PERMISSION', saves: 'NOT_SUPPORTED' } }, ['engagement', 'likes', 'comments', 'shares']);
    expect(reading.figures.engagement).toBe(5);
    expect(reading.gaps.engagement).toBeUndefined();
  });

  it('keeps the network’s own engagement, and gives none when nothing is known of it', () => {
    expect(whole({ figures: { engagement: 90, likes: 3 }, gaps: {} }, ['engagement', 'likes']).figures.engagement).toBe(90);
    const unknown = whole({ figures: {}, gaps: { likes: 'RATE_LIMITED' } }, ['engagement', 'likes']);
    expect(unknown.figures.engagement).toBeUndefined();
    expect(unknown.gaps.engagement).toBe('NOT_YET');
    expect(whole({ figures: { likes: 3 }, gaps: {} }, ['likes']).gaps.engagement).toBe('NOT_SUPPORTED');
  });
});

describe('gapOf', () => {
  it.each<[string, unknown, MetricGap]>([
    ['a transport failure', new GraphQLError('YouTube did not respond', { extensions: { code: 'BAD_GATEWAY' } }), 'UNAVAILABLE'],
    ['an answer that could not be read', new TypeError('x is not iterable'), 'UNAVAILABLE'],
    ['a dead token', meta(190), 'RECONNECT'],
    ['a 401', plain(401, 'Invalid Credentials'), 'RECONNECT'],
    ['an app call limit', meta(4), 'RATE_LIMITED'],
    ['a user call limit', meta(17), 'RATE_LIMITED'],
    ['a Page call limit', meta(80_001), 'RATE_LIMITED'],
    ['an Instagram call limit', meta(80_002), 'RATE_LIMITED'],
    ['a capability Meta never gave', meta(3), 'MISSING_PERMISSION'],
    ['a permission Meta never gave', meta(10), 'MISSING_PERMISSION'],
    ['a permission error of Meta’s', meta(200), 'MISSING_PERMISSION'],
    ['the last of the permission errors', meta(299), 'MISSING_PERMISSION'],
    ['a story too few people saw', meta(10, '(#10) Not enough viewers for the media to show insights'), 'NOT_ENOUGH_DATA'],
    ['a metric Meta withdrew', meta(100, '(#100) The value must be a valid insights metric'), 'NOT_SUPPORTED'],
    ['no metric at all', meta(3001), 'NOT_SUPPORTED'],
    ['a post that is gone', meta(100, 'Unsupported get request', 33), 'POST_NOT_FOUND'],
    ['a bad moment of Meta’s', meta(2), 'UNAVAILABLE'],
    ['an unknown Meta code on a 500', meta(987, 'odd', undefined, 500), 'UNAVAILABLE'],
    ['an API switched off', plain(403, 'YouTube Analytics API has not been used in project 1 before or it is disabled.'), 'API_NOT_ENABLED'],
    ['a spent quota', plain(403, 'The request cannot be completed because you have exceeded your quota.'), 'RATE_LIMITED'],
    ['a plan too small', plain(403, 'You currently have access to a subset of endpoints. You may need a different access level.'), 'ACCESS_LEVEL'],
    ['a scope not granted', plain(403, 'Request had insufficient authentication scopes.'), 'MISSING_PERMISSION'],
    ['credits that ran out', plain(402, 'Your enrolled account does not have any credits'), 'ACCESS_LEVEL'],
    ['a 404', plain(404, 'Not Found'), 'POST_NOT_FOUND'],
    ['a retired version', plain(426, 'Requested version 202509 is not active'), 'API_VERSION'],
    ['a 429', plain(429, 'Too Many Requests'), 'RATE_LIMITED'],
    ['a 503', plain(503, 'Service Unavailable'), 'UNAVAILABLE'],
    ['a 400', plain(400, 'Unknown metric'), 'NOT_SUPPORTED'],
  ])('%s is %#', (_what, error, gap) => expect(gapOf(error)).toBe(gap));
});

describe('what a connection may read', () => {
  it('goes by what it was granted, and lets one that never recorded it try', () => {
    expect(allowed(['a'], ['b', 'a'])).toBe(true);
    expect(allowed(['a'], ['b'])).toBe(false);
    expect(allowed([], ['b'])).toBe(true);
    expect(allowed(['a'], [])).toBe(true);
  });

  it('lists the figures of a network in the one order they are shown in', () => {
    expect(metricsOf({ likes: [], views: ['x'] })).toEqual(['views', 'likes']);
  });
});

describe('inTurn', () => {
  const key = (id: string) => id;
  const good: Reading = { figures: { likes: 1 }, gaps: {} };

  it('asks about each, and one that fails does not stop the rest', async () => {
    const read = jest.fn(async (id: string) => {
      if (id === 'b') throw meta(100, 'Unsupported get request', 33);
      return { figures: { ...good.figures }, gaps: {} };
    });
    const found = await inTurn(['a', 'b', 'c'], key, ['likes'], read);
    expect(read).toHaveBeenCalledTimes(3);
    expect(found.get('b')?.gaps.likes).toBe('POST_NOT_FOUND');
    expect(found.get('c')?.figures.likes).toBe(1);
  });

  it.each<[MetricGap, unknown]>([
    ['RATE_LIMITED', meta(17)],
    ['RECONNECT', meta(190)],
  ])('stops asking once it is told %s', async (gap, error) => {
    const read = jest.fn(() => Promise.reject(error));
    const found = await inTurn(['a', 'b', 'c'], key, ['likes'], read);
    expect(read).toHaveBeenCalledTimes(1);
    expect([...found.values()].map((reading) => reading.gaps.likes)).toEqual([gap, gap, gap]);
  });

  it('stops as well when only a part of a reading was refused for the whole account', async () => {
    const read = jest.fn(async () => ({ figures: { likes: 2 }, gaps: { views: 'RATE_LIMITED' as const } }));
    const found = await inTurn(['a', 'b'], key, ['likes', 'views'], read);
    expect(read).toHaveBeenCalledTimes(1);
    expect(found.get('a')?.figures.likes).toBe(2);
    expect(found.get('b')?.gaps).toMatchObject({ likes: 'RATE_LIMITED', views: 'RATE_LIMITED' });
  });

  it('says the same of everything that is missing for one reason', () => {
    expect(missing(['views', 'likes'], 'DISCONNECTED')).toEqual({ figures: {}, gaps: { views: 'DISCONNECTED', likes: 'DISCONNECTED' } });
  });
});

describe('lookEach', () => {
  const posts = ['a', 'b', 'c'].map((id) => post(id));

  it('asks about each, and one in a bad moment does not stop the rest', async () => {
    const refusals: Readonly<Record<string, SocialApiError>> = { a: meta(100, 'Unsupported get request', 33), b: meta(2) };
    const ask = jest.fn((id: string) => (refusals[id] ? Promise.reject(refusals[id]) : Promise.resolve()));
    expect([...(await lookEach(posts, ask))]).toEqual([['a', 'GONE'], ['b', 'UNKNOWN'], ['c', 'THERE']]);
  });

  it.each([['it is asked too often', meta(17)], ['the access is over', meta(190)]])('stops asking once %s, and knows of no other', async (_what, error) => {
    const ask = jest.fn(() => Promise.reject(error));
    expect([...(await lookEach(posts, ask)).values()]).toEqual(['UNKNOWN', 'UNKNOWN', 'UNKNOWN']);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
