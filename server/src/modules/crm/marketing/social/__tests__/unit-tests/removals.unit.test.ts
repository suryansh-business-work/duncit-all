/**
 * Taking a comment down on each network: every URL, method, header and body is
 * asserted against a faked outbound fetch, so what is asked of a network is
 * exactly what its API documents for the owner of a post.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { outboundFetch } from '@utils/outboundFetch';
import { REMOVERS, linkedinCommentId } from '../../providers/removals';
import type { SocialAccountHandle, SocialPlatform, SocialProvider } from '../../social.types';

const mockFetch = outboundFetch as jest.Mock;
const CREDS = { clientId: 'app', clientSecret: 'shh', redirectUri: 'https://api.duncit.test/social/callback', version: 'v21.0' };
const TARGET = { comment_id: 'c-9', post_id: 'p-3' };

const handle = (platform: SocialPlatform, over: Partial<SocialAccountHandle> = {}): SocialAccountHandle => ({
  provider: platform as SocialProvider,
  platform,
  external_id: 'acct-1',
  handle: 'duncit',
  access_token: `${platform.toLowerCase()}-tok`,
  refresh_token: '',
  meta: {},
  ...over,
});

const answer = (body: unknown, status = 200) =>
  mockFetch.mockResolvedValueOnce({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body), headers: new Headers() });

/** YouTube answers a successful moderation with 204 and no body at all. */
const noContent = () =>
  mockFetch.mockResolvedValueOnce({
    ok: true,
    status: 204,
    json: () => Promise.reject(new SyntaxError('Unexpected end of JSON input')),
    headers: new Headers(),
  });

const call = () => {
  const [service, url, init] = mockFetch.mock.calls[0] as [string, string, RequestInit];
  return { service, url: new URL(url), init, headers: (init.headers ?? {}) as Record<string, string> };
};

beforeEach(() => mockFetch.mockReset());

describe('how each network takes a comment down', () => {
  it('deletes where the API deletes, hides where it can only hide, rejects on YouTube', () => {
    expect(Object.fromEntries(Object.entries(REMOVERS).map(([platform, remover]) => [platform, remover.how]))).toEqual({
      INSTAGRAM: 'DELETE',
      FACEBOOK: 'DELETE',
      THREADS: 'HIDE',
      YOUTUBE: 'REJECT',
      LINKEDIN: 'DELETE',
      X: 'HIDE',
    });
  });

  it('deletes an Instagram comment on the host its token belongs to', async () => {
    answer({ success: true });
    await REMOVERS.INSTAGRAM.remove(handle('INSTAGRAM'), TARGET, CREDS);
    const direct = call();
    expect(direct.service).toBe('Instagram');
    expect(`${direct.url.origin}${direct.url.pathname}`).toBe('https://graph.instagram.com/v21.0/c-9');
    expect(direct.url.searchParams.get('access_token')).toBe('instagram-tok');
    expect(direct.init.method).toBe('DELETE');

    mockFetch.mockReset();
    answer({ success: true });
    await REMOVERS.INSTAGRAM.remove(handle('INSTAGRAM', { meta: { login: 'FACEBOOK' } }), TARGET, CREDS);
    expect(call().url.origin).toBe('https://graph.facebook.com');
  });

  it('deletes a Facebook comment with the Page’s token', async () => {
    answer({ success: true });
    await REMOVERS.FACEBOOK.remove(handle('FACEBOOK'), TARGET, CREDS);
    const { url, init } = call();
    expect(`${url.origin}${url.pathname}`).toBe('https://graph.facebook.com/v21.0/c-9');
    expect(url.searchParams.get('access_token')).toBe('facebook-tok');
    expect(init.method).toBe('DELETE');
  });

  it('hides a Threads reply, which Threads will not let anyone else delete', async () => {
    answer({ success: true });
    await REMOVERS.THREADS.remove(handle('THREADS'), TARGET, CREDS);
    const { url, init } = call();
    expect(url.href).toBe('https://graph.threads.net/v21.0/c-9/manage_reply');
    expect(init.method).toBe('POST');
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({ hide: 'true', access_token: 'threads-tok' });
  });

  it('rejects a YouTube comment, and takes the empty 204 for a yes', async () => {
    noContent();
    await expect(REMOVERS.YOUTUBE.remove(handle('YOUTUBE'), TARGET, CREDS)).resolves.toBeUndefined();
    const { url, init, headers } = call();
    expect(`${url.origin}${url.pathname}`).toBe('https://www.googleapis.com/youtube/v3/comments/setModerationStatus');
    // Google refuses the call when banAuthor is sent with it, so only these two go.
    expect(Object.fromEntries(url.searchParams)).toEqual({ id: 'c-9', moderationStatus: 'rejected' });
    expect(init.method).toBe('POST');
    expect(headers).toEqual({ Authorization: 'Bearer youtube-tok' });
  });

  it('deletes a LinkedIn comment as the Page, under its post', async () => {
    answer({});
    const target = { comment_id: 'urn:li:comment:(urn:li:activity:7,70172482676457473)', post_id: 'urn:li:share:7' };
    await REMOVERS.LINKEDIN.remove(handle('LINKEDIN', { external_id: '12345' }), target, { ...CREDS, version: '202510' });
    const { url, init, headers } = call();
    expect(`${url.origin}${url.pathname}`).toBe('https://api.linkedin.com/rest/socialActions/urn%3Ali%3Ashare%3A7/comments/70172482676457473');
    expect(url.searchParams.get('actor')).toBe('urn:li:organization:12345');
    expect(init.method).toBe('DELETE');
    expect(headers).toMatchObject({ Authorization: 'Bearer linkedin-tok', 'LinkedIn-Version': '202510', 'X-Restli-Protocol-Version': '2.0.0' });
  });

  it('hides a reply on X, which deletes only what the account wrote', async () => {
    answer({ data: { hidden: true } });
    await REMOVERS.X.remove(handle('X'), TARGET, CREDS);
    const { url, init, headers } = call();
    expect(url.href).toBe('https://api.x.com/2/tweets/c-9/hidden');
    expect(init.method).toBe('PUT');
    expect(headers).toMatchObject({ Authorization: 'Bearer x-tok', 'content-type': 'application/json' });
    expect(JSON.parse(String(init.body))).toEqual({ hidden: true });
  });

  it('says what the network refused', async () => {
    answer({ error: { message: 'Unsupported delete request', code: 100 } }, 400);
    await expect(REMOVERS.FACEBOOK.remove(handle('FACEBOOK'), TARGET, CREDS)).rejects.toMatchObject({ message: 'Facebook: Unsupported delete request', status: 400, expired: false });
  });

  it('marks a refused token as expired', async () => {
    answer({ title: 'Unauthorized' }, 401);
    await expect(REMOVERS.X.remove(handle('X'), TARGET, CREDS)).rejects.toMatchObject({ expired: true });
  });
});

describe('linkedinCommentId', () => {
  it.each([
    ['urn:li:comment:(urn:li:activity:7,8)', '8'],
    ['urn:li:comment:(urn:li:ugcPost:70161431162413057,70172482676457473)', '70172482676457473'],
    ['8', '8'],
  ])('reads %s as %s', (external, id) => {
    expect(linkedinCommentId(external)).toBe(id);
  });
});
