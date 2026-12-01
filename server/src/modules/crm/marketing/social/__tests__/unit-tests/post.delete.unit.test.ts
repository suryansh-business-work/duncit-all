/**
 * Taking a post down, network by network: the exact address, method and
 * authorisation each one takes, the permission each needs, and what counts as
 * a post that is already gone. The outbound fetch is faked.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { outboundFetch } from '@utils/outboundFetch';
import { SocialApiError } from '../../providers/http';
import { POST_DELETERS, isAlreadyGone, mayDelete } from '../../providers/post.delete';
import { SOCIAL_PLATFORMS, type SocialAccountHandle } from '../../social.types';

const mockFetch = outboundFetch as jest.Mock;
const CREDS = { clientId: 'app', clientSecret: 'shh', redirectUri: 'https://api.duncit.test/social/callback', version: 'v23.0' };
const handle = (over: Partial<SocialAccountHandle>): SocialAccountHandle => ({
  provider: 'X',
  platform: 'X',
  external_id: '42',
  handle: 'duncit',
  access_token: 'tok',
  refresh_token: '',
  meta: {},
  ...over,
});

const answer = (body: unknown, status = 200) =>
  mockFetch.mockResolvedValueOnce({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body), headers: new Headers() });

const call = () => {
  const [service, url, init] = mockFetch.mock.calls[0] as [string, string, RequestInit];
  return { service, url: new URL(url), method: init.method, headers: init.headers as Record<string, string> | undefined };
};

beforeEach(() => mockFetch.mockReset());

describe('deleting a post on its network', () => {
  it('asks Facebook by the post id, with the Page token', async () => {
    answer({ success: true });
    await POST_DELETERS.FACEBOOK.remove(handle({ provider: 'FACEBOOK', platform: 'FACEBOOK' }), '42_7', CREDS);
    const { service, url, method } = call();
    expect(service).toBe('Facebook');
    expect(method).toBe('DELETE');
    expect(`${url.origin}${url.pathname}`).toBe('https://graph.facebook.com/v23.0/42_7');
    expect(url.searchParams.get('access_token')).toBe('tok');
  });

  it('asks Instagram on the host its token belongs to', async () => {
    answer({ success: true });
    await POST_DELETERS.INSTAGRAM.remove(handle({ provider: 'INSTAGRAM', platform: 'INSTAGRAM' }), '900', CREDS);
    expect(call().url.host).toBe('graph.instagram.com');

    mockFetch.mockReset();
    answer({ success: true });
    await POST_DELETERS.INSTAGRAM.remove(handle({ provider: 'FACEBOOK', platform: 'INSTAGRAM' }), '900', CREDS);
    expect(call().url.host).toBe('graph.facebook.com');
    expect(call().url.pathname).toBe('/v23.0/900');
  });

  it('asks Threads by the post id', async () => {
    answer({ success: true });
    await POST_DELETERS.THREADS.remove(handle({ provider: 'THREADS', platform: 'THREADS' }), '55', CREDS);
    const { url, method } = call();
    expect(method).toBe('DELETE');
    expect(`${url.origin}${url.pathname}`).toBe('https://graph.threads.net/v23.0/55');
    expect(url.searchParams.get('access_token')).toBe('tok');
  });

  it('asks YouTube for the video, and reads its empty answer as done', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, status: 204, json: () => Promise.reject(new SyntaxError('no body')), headers: new Headers() });
    await POST_DELETERS.YOUTUBE.remove(handle({ provider: 'YOUTUBE', platform: 'YOUTUBE' }), 'vid9', CREDS);
    const { url, method, headers } = call();
    expect(method).toBe('DELETE');
    expect(url.searchParams.get('id')).toBe('vid9');
    expect(headers).toEqual({ Authorization: 'Bearer tok' });
  });

  it('names the LinkedIn post by its URN, as LinkedIn takes it', async () => {
    answer({}, 204);
    await POST_DELETERS.LINKEDIN.remove(handle({ provider: 'LINKEDIN', platform: 'LINKEDIN' }), 'urn:li:share:77', { ...CREDS, version: '202601' });
    const { url, method, headers } = call();
    expect(method).toBe('DELETE');
    expect(url.pathname).toBe('/rest/posts/urn%3Ali%3Ashare%3A77');
    expect(headers).toMatchObject({ Authorization: 'Bearer tok', 'LinkedIn-Version': '202601', 'X-RestLi-Method': 'DELETE' });
  });

  it('asks X for the post', async () => {
    answer({ data: { deleted: true } });
    await POST_DELETERS.X.remove(handle({}), '1700', CREDS);
    const { url, method, headers } = call();
    expect(method).toBe('DELETE');
    expect(url.href).toBe('https://api.x.com/2/tweets/1700');
    expect(headers).toEqual({ Authorization: 'Bearer tok' });
  });

  it('passes on what the network refused with', async () => {
    answer({ error: { message: 'Permissions error', code: 200 } }, 403);
    await expect(POST_DELETERS.FACEBOOK.remove(handle({}), '42_7', CREDS)).rejects.toThrow('Facebook: Permissions error');
  });
});

describe('who may delete', () => {
  it.each([...SOCIAL_PLATFORMS])('%s needs its own permission', (platform) => {
    expect(mayDelete(platform, ['something_else'])).toBe(false);
    expect(mayDelete(platform, ['something_else', POST_DELETERS[platform].scope])).toBe(true);
  });

  it('leaves it to the network when the connection names no permissions', () => {
    expect(mayDelete('X', [])).toBe(true);
  });
});

describe('a post that is already gone', () => {
  it('is one the network answers 404 or 410 for, and nothing else', () => {
    const refused = (status: number) => new SocialApiError('X', status, 'no', false);
    expect(isAlreadyGone(refused(404))).toBe(true);
    expect(isAlreadyGone(refused(410))).toBe(true);
    // Meta says 400 for a post that is gone and for one it will not show: not proof.
    expect(isAlreadyGone(refused(400))).toBe(false);
    expect(isAlreadyGone(new Error('404'))).toBe(false);
  });
});
