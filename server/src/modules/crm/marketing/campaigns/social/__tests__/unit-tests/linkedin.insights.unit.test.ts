/** A LinkedIn Page's analytics: its posts' organic counts, and the Page itself by the day. */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { LINKEDIN_SCOPES, linkedinConnector } from '../../../../social/providers/linkedin';
import { ACCOUNT_METRICS, SOCIAL_METRICS } from '../../insights/insight.types';
import { linkedinInsights } from '../../insights/linkedin.insights';
import { NOW, account, answer, asked, header, hoursAgo, network, of, post, refuse, silence, unexplained } from '../fakeNetwork';

const page = (scopes: readonly string[] = LINKEDIN_SCOPES) => {
  const open = account('LINKEDIN', scopes);
  return { ...open, creds: { ...open.creds, version: '202611' } };
};
const read = (posts: Parameters<typeof linkedinInsights.readPostInsights>[1], open = page()) => linkedinInsights.readPostInsights(open, posts, NOW);

const SHARE = 'urn:li:share:7132564752928563200';
const UGC = 'urn:li:ugcPost:7132402731377438720';
const counts = (over: Record<string, number> = {}) => ({ impressionCount: 900, uniqueImpressionsCount: 700, likeCount: 14, commentCount: 3, shareCount: 2, clickCount: 40, ...over });

const raw = (index: number): string => network.mock.calls[index][1];

beforeEach(() => network.mockReset());

describe('the permission', () => {
  it('asks for the one the Community Management API grants, and reads with the older one too', async () => {
    const url = new URL(linkedinConnector.authorizeUrl({ creds: page().creds, state: 's', challenge: 'c' }));
    expect(url.searchParams.get('scope')).toBe('r_organization_social w_organization_social rw_organization_admin');
    answer({ elements: [{ share: SHARE, totalShareStatistics: counts() }] });
    expect(of(await read([post(SHARE)], page(['r_organization_social', 'r_organization_admin'])), SHARE).figures.views).toBe(900);
  });

  it('asks nothing without either', async () => {
    const reading = of(await read([post(SHARE)], page(['r_organization_social'])), SHARE);
    expect(network).not.toHaveBeenCalled();
    expect(reading.gaps).toMatchObject({ views: 'MISSING_PERMISSION', post_clicks: 'MISSING_PERMISSION', saves: 'NOT_SUPPORTED' });
  });
});

describe('posts', () => {
  it('reads both kinds in one call', async () => {
    answer({ elements: [{ share: SHARE, totalShareStatistics: counts() }, { ugcPost: UGC, totalShareStatistics: counts({ likeCount: -1 }) }] });
    const readings = await read([post(SHARE), post(UGC)]);
    expect(raw(0)).toBe(
      `https://api.linkedin.com/rest/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=urn%3Ali%3Aorganization%3A9001&shares=List(${encodeURIComponent(SHARE)})&ugcPosts=List(${encodeURIComponent(UGC)})`
    );
    expect(header(0, 'LinkedIn-Version')).toBe('202611');
    expect(of(readings, SHARE).figures).toEqual({ views: 900, reach: 700, likes: 14, comments: 3, shares: 2, post_clicks: 40, engagement: 19 });
    // Unliking an ad's like takes one away that was never counted.
    expect(of(readings, UGC).figures.likes).toBe(0);
    expect(of(readings, SHARE).gaps).toMatchObject({ link_clicks: 'NOT_SUPPORTED', follows: 'NOT_SUPPORTED', watch_time_s: 'NOT_SUPPORTED' });
  });

  it('takes a post left out of the answer for one nobody has seen, as LinkedIn says it is', async () => {
    answer({ elements: [] });
    const { figures } = of(await read([post(SHARE)]), SHARE);
    expect(figures).toMatchObject({ views: 0, likes: 0, engagement: 0 });
  });

  it('does not make a zero of a count LinkedIn left out', async () => {
    answer({ elements: [{ share: SHARE, totalShareStatistics: { impressionCount: 5 } }] });
    expect(of(await read([post(SHARE)]), SHARE)).toMatchObject({ figures: { views: 5 }, gaps: { reach: 'NOT_YET', likes: 'NOT_YET' } });
  });

  it('names fifty at a time', async () => {
    const posts = Array.from({ length: 51 }, (_one, index) => post(`urn:li:share:${index}`));
    answer({ elements: [] });
    answer({ elements: [{ share: 'urn:li:share:50', totalShareStatistics: counts() }] });
    const readings = await read(posts);
    expect(network).toHaveBeenCalledTimes(2);
    expect(raw(1)).toContain('shares=List(urn%3Ali%3Ashare%3A50)');
    expect(of(readings, 'urn:li:share:50').figures.views).toBe(900);
  });

  it('leaves out what it has no name for, and what LinkedIn no longer keeps', async () => {
    const readings = await read([post('urn:li:activity:5'), post(SHARE, { published_at: hoursAgo(24 * 366) })]);
    expect(network).not.toHaveBeenCalled();
    expect(of(readings, 'urn:li:activity:5').gaps.views).toBe('NO_POST_ID');
    expect(of(readings, SHARE).gaps.views).toBe('TOO_OLD');
  });

  it.each([
    ['MISSING_PERMISSION', 403, { status: 403, code: 'ACCESS_DENIED', message: 'Not enough permissions to access: partnerApiOrganizationalEntityShareStatistics' }],
    ['RATE_LIMITED', 429, { status: 429, message: 'Resource level throttle APPLICATION DAY limit' }],
    ['API_VERSION', 426, { status: 426, code: 'NONEXISTENT_VERSION', message: 'Requested version 20250901 is not active' }],
    ['RECONNECT', 401, { status: 401, message: 'Expired access token' }],
  ])('says %s', async (gap, status, body) => {
    refuse(status, body);
    const reading = of(await read([post(SHARE)]), SHARE);
    expect(reading).toMatchObject({ figures: {}, gaps: { views: gap, engagement: gap } });
    expect(unexplained(reading, SOCIAL_METRICS)).toEqual([]);
  });

  it('is unavailable when there is no answer', async () => {
    silence();
    expect(of(await read([post(SHARE)]), SHARE).gaps.views).toBe('UNAVAILABLE');
  });
});

describe('the Page by the day', () => {
  const day = (key: string) => ({ key, start: new Date(`${key}T00:00:00Z`), end: new Date(`${key}T24:00:00Z`) });
  const days = [day('2026-11-29'), day('2026-11-28')];
  const at = (key: string) => ({ timeRange: { start: Date.parse(`${key}T00:00:00Z`) } });

  it('puts the three analytics together', async () => {
    answer({ elements: [{ ...at('2026-11-28'), totalShareStatistics: counts() }, { ...at('2026-11-29') }] });
    answer({ elements: [{ ...at('2026-11-28'), totalPageStatistics: { views: { allPageViews: { pageViews: 33 } } } }, at('2026-11-29')] });
    answer({ elements: [{ ...at('2026-11-28'), followerGains: { organicFollowerGain: 6, paidFollowerGain: 1 } }, { ...at('2026-11-29'), followerGains: { organicFollowerGain: 2 } }] });
    const readings = await linkedinInsights.readAccountInsights(page(), days);
    expect(asked().map((url) => url.pathname)).toEqual(['/rest/organizationalEntityShareStatistics', '/rest/organizationPageStatistics', '/rest/organizationalEntityFollowerStatistics']);
    const start = Date.parse('2026-11-28T00:00:00Z');
    expect(raw(0)).toContain(`&timeIntervals=(timeRange:(start:${start},end:${start + 2 * 86_400_000}),timeGranularityType:DAY)`);
    expect(raw(1)).toContain('?q=organization&organization=urn%3Ali%3Aorganization%3A9001&');
    expect(of(readings, '2026-11-28').figures).toMatchObject({ views: 900, reach: 700, engagement: 19, profile_visits: 33, follows: 7 });
    expect(of(readings, '2026-11-29')).toMatchObject({ figures: { follows: 2 }, gaps: { views: 'NOT_YET', profile_visits: 'NOT_YET' } });
    for (const reading of readings.values()) expect(unexplained(reading, ACCOUNT_METRICS)).toEqual([]);
  });

  it('loses one of them and not the others', async () => {
    refuse(403, { message: 'Not enough permissions' });
    answer({ elements: [] });
    answer({ elements: [at('2026-11-28')] });
    const { gaps } = of(await linkedinInsights.readAccountInsights(page(), days), '2026-11-28');
    expect(gaps).toMatchObject({ views: 'MISSING_PERMISSION', profile_visits: 'NOT_YET', follows: 'NOT_YET' });
    network.mockReset();
    answer({});
    refuse(500, {});
    refuse(429, {});
    expect(of(await linkedinInsights.readAccountInsights(page(), days), '2026-11-28').gaps).toMatchObject({ views: 'NOT_YET', profile_visits: 'UNAVAILABLE', follows: 'RATE_LIMITED' });
  });

  it('asks nothing without the permission', async () => {
    expect(of(await linkedinInsights.readAccountInsights(page(['r_organization_social']), days), '2026-11-29').gaps.follows).toBe('MISSING_PERMISSION');
    expect(network).not.toHaveBeenCalled();
  });
});

describe('looking for a post', () => {
  it('asks for each by its id, and tells there from gone', async () => {
    answer({ id: SHARE });
    refuse(404, { message: 'Not Found' });
    const found = await linkedinInsights.lookUp(page(), [post(SHARE), post('not-an-urn'), post(UGC)]);
    expect(network).toHaveBeenCalledTimes(2);
    expect(raw(0)).toBe(`https://api.linkedin.com/rest/posts/${encodeURIComponent(SHARE)}`);
    expect(header(0, 'LinkedIn-Version')).toBe('202611');
    expect([...found]).toEqual([[SHARE, 'THERE'], [UGC, 'GONE']]);
  });

  it('does not know of one it may not see', async () => {
    refuse(403, { message: 'Not enough permissions' });
    expect([...(await linkedinInsights.lookUp(page(), [post(SHARE)]))]).toEqual([[SHARE, 'UNKNOWN']]);
  });
});
