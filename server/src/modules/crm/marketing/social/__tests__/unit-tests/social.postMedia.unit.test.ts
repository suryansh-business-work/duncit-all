/**
 * Where a post's pictures are now: read live through the account's own token,
 * cached for a few minutes (never past a link's own expiry), and — only when
 * the network cannot be read — the link saved at sync time while it is still
 * valid. Each post answers on its own with an error code the AI can act on.
 * The models, the credentials, the token refresh, the Graph reader and Redis
 * are faked.
 */
jest.mock('@config/redis', () => ({ cacheGet: jest.fn(), cacheSet: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));
jest.mock('../../social.model', () => ({ SocialPostModel: { find: jest.fn() }, SocialAccountModel: { find: jest.fn() } }));
jest.mock('../../social.credentials', () => ({ socialCredentials: jest.fn() }));
jest.mock('../../social.sync', () => ({ freshHandle: jest.fn() }));
jest.mock('../../providers/meta.media', () => ({ readPostMedia: jest.fn() }));
jest.mock('../../social.service', () => ({
  pubPost: (doc: { _id: unknown; platform: string; account_id: string }, accounts: Map<string, { name: string }>) => ({
    id: String(doc._id),
    platform: doc.platform,
    account_name: accounts.get(doc.account_id)?.name ?? '',
  }),
}));

import { GraphQLError } from 'graphql';
import { cacheGet, cacheSet } from '@config/redis';
import { logs } from '@observability/log';
import { SocialApiError } from '../../providers/http';
import { readPostMedia } from '../../providers/meta.media';
import { SocialAccountModel, SocialPostModel } from '../../social.model';
import { socialCredentials } from '../../social.credentials';
import { freshHandle } from '../../social.sync';
import { cdnExpiresAt, isCdnUrlExpiring, MAX_MEDIA_POSTS, socialPostsMedia } from '../../social.postMedia';

const m = (fn: unknown) => fn as jest.Mock;
const NOW = Date.UTC(2026, 10, 29, 12, 0, 0);
const hex = (ms: number) => Math.floor(ms / 1000).toString(16);
const cdn = (name: string, expiresAt = NOW + 3 * 86_400_000) => `https://scontent.xx.fbcdn.net/${name}.jpg?oe=${hex(expiresAt)}`;

const POST_ID = '65f0a1b2c3d4e5f6a7b8c9d0';
const ACCOUNT_ID = '65f0a1b2c3d4e5f6a7b8c9d1';
const CREDS = { clientId: 'app', clientSecret: 'shh', redirectUri: 'https://api/cb', version: 'v23.0' };

const postDoc = (over: Record<string, unknown> = {}) => ({
  _id: POST_ID,
  account_id: ACCOUNT_ID,
  platform: 'FACEBOOK',
  external_id: '1001_2002',
  media_url: cdn('stored'),
  ...over,
});
const accountDoc = (over: Record<string, unknown> = {}) => ({
  _id: ACCOUNT_ID,
  provider: 'FACEBOOK',
  platform: 'FACEBOOK',
  name: 'Duncit',
  followers: 1200,
  env_entry_id: null,
  access_token: 'sealed',
  refresh_token: '',
  ...over,
});
const item = (url: string, over: Record<string, unknown> = {}) => ({ index: 0, type: 'IMAGE', image_url: url, video_url: '', width: 1080, height: 1350, duration_seconds: null, ...over });

const lean = (rows: unknown[]) => ({ lean: jest.fn().mockResolvedValue(rows), select: jest.fn().mockReturnThis() });
function stored(posts: unknown[], accounts: unknown[] = [accountDoc()]) {
  m(SocialPostModel.find).mockReturnValue(lean(posts));
  const accountQuery = lean(accounts);
  m(SocialAccountModel.find).mockReturnValue(accountQuery);
  return accountQuery;
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
  for (const fn of [cacheGet, cacheSet, socialCredentials, freshHandle, readPostMedia, SocialPostModel.find, SocialAccountModel.find, logs.server.warn, logs.server.error]) m(fn).mockReset();
  m(cacheGet).mockResolvedValue(null);
  m(socialCredentials).mockResolvedValue(CREDS);
  m(freshHandle).mockResolvedValue({ platform: 'FACEBOOK', access_token: 'live-token' });
});

afterEach(() => jest.useRealTimers());

describe('cdnExpiresAt / isCdnUrlExpiring', () => {
  it('reads the oe parameter as hex seconds', () => {
    expect(cdnExpiresAt('https://scontent.xx.fbcdn.net/a.jpg?oe=6A2B3C4D')).toBe(0x6a2b3c4d * 1000);
  });

  it.each(['https://scontent.xx.fbcdn.net/a.jpg', 'not a url', 'https://x.fbcdn.net/a.jpg?oe=zz'])('says nothing about %p', (url) => {
    expect(cdnExpiresAt(url)).toBeNull();
    expect(isCdnUrlExpiring(url, NOW)).toBe(false);
  });

  it('treats a link inside the margin as expiring, and an empty link as not', () => {
    expect(isCdnUrlExpiring(cdn('a', NOW - 1000), NOW, 0)).toBe(true);
    expect(isCdnUrlExpiring(cdn('a', NOW + 5 * 60_000), NOW)).toBe(true);
    expect(isCdnUrlExpiring(cdn('a', NOW + 5 * 60_000), NOW, 0)).toBe(false);
    expect(isCdnUrlExpiring('', NOW)).toBe(false);
  });
});

describe('socialPostsMedia', () => {
  it('reads the post live with the account tokens, caches the list for 10 minutes, and never hands a token back', async () => {
    const accountQuery = stored([postDoc({ media_url: cdn('stored', NOW - 86_400_000) })]);
    const live = [item(cdn('fresh'))];
    m(readPostMedia).mockResolvedValue(live);
    const [result] = await socialPostsMedia([POST_ID]);
    expect(result).toEqual({
      post_id: POST_ID,
      post: { id: POST_ID, platform: 'FACEBOOK', account_name: 'Duncit' },
      items: live,
      source: 'META_API',
      stored_url_expired: true,
      error_code: null,
      error: null,
      warning: null,
    });
    expect(accountQuery.select).toHaveBeenCalledWith('+access_token +refresh_token');
    expect(readPostMedia).toHaveBeenCalledWith({ platform: 'FACEBOOK', access_token: 'live-token' }, '1001_2002', CREDS);
    expect(cacheSet).toHaveBeenCalledWith(`social:post-media:v1:${POST_ID}`, live, 600);
    expect(JSON.stringify(result)).not.toMatch(/sealed|live-token/);
  });

  it('answers from the cache while its links are good, without calling Meta', async () => {
    stored([postDoc()]);
    m(cacheGet).mockResolvedValue([item(cdn('cached'))]);
    const [result] = await socialPostsMedia([POST_ID]);
    expect(result.items[0].image_url).toBe(cdn('cached'));
    expect(readPostMedia).not.toHaveBeenCalled();
  });

  it('reads again when a cached link is about to expire, or when refresh is asked', async () => {
    stored([postDoc()]);
    m(cacheGet).mockResolvedValue([item(cdn('cached', NOW + 60_000))]);
    m(readPostMedia).mockResolvedValue([item(cdn('fresh'))]);
    expect((await socialPostsMedia([POST_ID]))[0].items[0].image_url).toBe(cdn('fresh'));
    m(cacheGet).mockClear();
    await socialPostsMedia([POST_ID], true);
    expect(cacheGet).not.toHaveBeenCalled();
    expect(readPostMedia).toHaveBeenCalledTimes(2);
  });

  it('falls back to the saved link, marked STORED with the reason, when the token has expired but the link has not', async () => {
    stored([postDoc()]);
    m(freshHandle).mockRejectedValue(new SocialApiError('Facebook', 401, 'token expired', true));
    const [result] = await socialPostsMedia([POST_ID]);
    expect(result).toMatchObject({ source: 'STORED', error_code: null, stored_url_expired: false, items: [item(cdn('stored'), { width: null, height: null })] });
    expect(result.warning).toBe('The FACEBOOK connection has expired — reconnect the account under Marketing › Social › Accounts. Showing the picture saved at the last sync.');
    expect(cacheSet).not.toHaveBeenCalled();
    expect(logs.server.warn).toHaveBeenCalledWith('social-media', 'resolvePostMedia', expect.objectContaining({ code: 'META_TOKEN_EXPIRED', post_id: POST_ID }));
  });

  it.each([
    ['an expired token', new SocialApiError('Facebook', 401, 'token expired', true), 'META_TOKEN_EXPIRED', /reconnect the account/],
    ['a Meta refusal', new SocialApiError('Facebook', 400, 'Unsupported get request', false), 'META_API_ERROR', /^Facebook: Unsupported get request$/],
    ['an unreachable Graph API', new GraphQLError('Facebook did not respond in time.', { extensions: { code: 'BAD_GATEWAY' } }), 'META_UNREACHABLE', /did not respond/],
  ])('reports %s as its code when the saved link has expired too', async (_case, error, code, message) => {
    stored([postDoc({ media_url: cdn('stored', NOW - 1000) })]);
    m(readPostMedia).mockRejectedValue(error);
    const [result] = await socialPostsMedia([POST_ID]);
    expect(result).toMatchObject({ error_code: code, items: [], source: null, stored_url_expired: true });
    expect(result.error).toMatch(message);
  });

  it('logs an unexpected failure in full and fails only that post', async () => {
    const other = '65f0a1b2c3d4e5f6a7b8c9d2';
    stored([postDoc({ media_url: '' }), postDoc({ _id: other, external_id: '1001_3003' })]);
    const boom = new Error('cipher failure');
    m(readPostMedia).mockRejectedValueOnce(boom).mockResolvedValueOnce([item(cdn('ok'))]);
    const results = await socialPostsMedia([POST_ID, other]);
    expect(results.map((row) => row.error_code)).toEqual(['MEDIA_READ_FAILED', null]);
    expect(results[0].error).toBe('The media could not be read. The error has been logged for the Duncit team.');
    expect(logs.server.error).toHaveBeenCalledWith('social-media', 'postMedia', expect.objectContaining({ error: boom }));
  });

  it('refuses before calling Meta when the app is not set up', async () => {
    stored([postDoc({ media_url: '' })]);
    m(socialCredentials).mockResolvedValue(null);
    const [result] = await socialPostsMedia([POST_ID]);
    expect(result.error_code).toBe('APP_NOT_CONFIGURED');
    expect(freshHandle).not.toHaveBeenCalled();
  });

  it('says NO_MEDIA for a post without a picture or video', async () => {
    stored([postDoc()]);
    m(readPostMedia).mockResolvedValue([]);
    expect((await socialPostsMedia([POST_ID]))[0]).toMatchObject({ error_code: 'NO_MEDIA', error: 'This post has no picture or video.' });
    expect(cacheSet).not.toHaveBeenCalled();
  });

  it('answers NOT_FOUND, PLATFORM_NOT_SUPPORTED and ACCOUNT_NOT_CONNECTED per post, in the order asked, each id once', async () => {
    const linkedin = '65f0a1b2c3d4e5f6a7b8c9d3';
    const orphan = '65f0a1b2c3d4e5f6a7b8c9d4';
    stored([postDoc({ _id: linkedin, platform: 'LINKEDIN' }), postDoc({ _id: orphan, account_id: '65f0a1b2c3d4e5f6a7b8c9ff' })]);
    const results = await socialPostsMedia(['not-an-id', linkedin, orphan, linkedin]);
    expect(results.map((row) => [row.post_id, row.error_code])).toEqual([
      ['not-an-id', 'NOT_FOUND'],
      [linkedin, 'PLATFORM_NOT_SUPPORTED'],
      [orphan, 'ACCOUNT_NOT_CONNECTED'],
    ]);
    expect(results[1].error).toBe('Media can be read for Facebook and Instagram posts; this one is on LINKEDIN.');
    expect(m(SocialPostModel.find).mock.calls[0][0]).toEqual({ _id: { $in: [linkedin, orphan] } });
    expect(readPostMedia).not.toHaveBeenCalled();
  });

  it(`refuses an empty list or more than ${MAX_MEDIA_POSTS} posts`, async () => {
    await expect(socialPostsMedia([' '])).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    const many = Array.from({ length: MAX_MEDIA_POSTS + 1 }, (_, i) => `65f0a1b2c3d4e5f6a7b8${String(i).padStart(4, '0')}`);
    await expect(socialPostsMedia(many)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(SocialPostModel.find).not.toHaveBeenCalled();
  });
});
