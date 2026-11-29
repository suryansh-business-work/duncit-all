/**
 * socialPostsMedia against a real database: the Marketing console's own role
 * check (the MCP media tools read through it), the posts and accounts as the
 * sync stores them, the token used server-side and never answered back, a
 * Facebook album and an Instagram carousel read live, and the saved link used
 * only while it is still valid. Meta is faked at the outbound fetch; the app's
 * keys at socialCredentials.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));

import { makeContext } from '@test/harness';
import { outboundFetch } from '@utils/outboundFetch';
import { socialCredentials } from '../../social.credentials';
import { SocialAccountModel, SocialPostModel } from '../../social.model';
import { socialResolvers } from '../../social.resolver';

const mockFetch = outboundFetch as jest.Mock;
const CREDS = { clientId: 'app-1', clientSecret: 'app-secret', redirectUri: 'https://api/cb', version: 'v23.0', configId: '' };
const DAY = 86_400_000;
const cdn = (name: string, expiresAt: number) => `https://scontent.xx.fbcdn.net/${name}.jpg?oe=${Math.floor(expiresAt / 1000).toString(16)}`;
const reply = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body, headers: new Headers() });

/** Async, so a refusal the role check throws at once still arrives as a rejection. */
const query = async (roles: string[] | null, ids: string[], refresh = false) =>
  socialResolvers.Query.socialPostsMedia({}, { ids, refresh }, makeContext(roles ? { roles } : null));

async function facebookPost(mediaUrl: string) {
  const account = await SocialAccountModel.create({
    provider: 'FACEBOOK',
    platform: 'FACEBOOK',
    external_id: '1001',
    name: 'Duncit',
    followers: 500,
    access_token: 'page-token-secret',
  });
  return SocialPostModel.create({
    account_id: String(account._id),
    platform: 'FACEBOOK',
    external_id: '1001_2002',
    text: "Duncit's Purpose",
    media_url: mediaUrl,
    published_at: new Date('2026-09-09T10:00:00Z'),
  });
}

beforeEach(() => {
  mockFetch.mockReset();
  (socialCredentials as jest.Mock).mockReset().mockResolvedValue(CREDS);
});

describe('socialPostsMedia — who may read it', () => {
  it.each([
    ['nobody signed in', null],
    ['a plain member', ['USER']],
    ['a partner', ['VENUE_PARTNER']],
  ])('refuses %s before reading anything', async (_case, roles) => {
    const doc = await facebookPost(cdn('stored', Date.now() + DAY));
    await expect(query(roles, [String(doc._id)])).rejects.toMatchObject({ extensions: { code: expect.stringMatching(/^(FORBIDDEN|UNAUTHENTICATED)$/) } });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it.each([['MARKETING_EDITOR'], ['MARKETING_MANAGER'], ['CITY_ADMIN'], ['SUPER_ADMIN']])('lets a %s read it', async (role) => {
    const doc = await facebookPost(cdn('stored', Date.now() + DAY));
    mockFetch.mockResolvedValueOnce(reply({ attachments: { data: [{ media_type: 'photo', media: { image: { src: cdn('live', Date.now() + 3 * DAY) } }, target: { id: '501' } }] } })).mockResolvedValueOnce(reply({}));
    const [result] = await query([role], [String(doc._id)]);
    expect(result.error_code).toBeNull();
  });
});

describe('socialPostsMedia — reading the media', () => {
  it('reads a Facebook album live with the opened Page token and never answers the token back', async () => {
    const doc = await facebookPost(cdn('stored', Date.now() - DAY));
    mockFetch
      .mockResolvedValueOnce(
        reply({
          attachments: {
            data: [
              {
                media_type: 'album',
                subattachments: {
                  data: [
                    { media_type: 'photo', media: { image: { src: cdn('a-small', Date.now() + 3 * DAY) } }, target: { id: '601' } },
                    { media_type: 'photo', media: { image: { src: cdn('b-small', Date.now() + 3 * DAY) } }, target: { id: '602' } },
                  ],
                },
              },
            ],
          },
        })
      )
      .mockResolvedValueOnce(reply({ 601: { images: [{ source: cdn('a-large', Date.now() + 3 * DAY), width: 2048, height: 2560 }] } }));
    const [result] = await query(['MARKETING_EDITOR'], [String(doc._id)]);
    expect(result).toMatchObject({ source: 'META_API', stored_url_expired: true, error_code: null, post: { account_name: 'Duncit', text: "Duncit's Purpose", platform: 'FACEBOOK' } });
    expect(result.items.map((item) => [item.index, item.width])).toEqual([
      [0, 2048],
      [1, null],
    ]);
    const graph = new URL(mockFetch.mock.calls[0][1] as string);
    expect(graph.pathname).toBe('/v23.0/1001_2002');
    expect(graph.searchParams.get('access_token')).toBe('page-token-secret');
    expect(JSON.stringify(result)).not.toContain('page-token-secret');
  });

  it('reads an Instagram carousel on the host its token belongs to', async () => {
    const account = await SocialAccountModel.create({ provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: '1784', name: 'duncit', access_token: 'ig-token', meta: { login: 'FACEBOOK' } });
    const doc = await SocialPostModel.create({ account_id: String(account._id), platform: 'INSTAGRAM', external_id: '1789', media_url: '', published_at: new Date('2026-09-29T09:00:00Z') });
    mockFetch.mockResolvedValueOnce(
      reply({
        id: '1789',
        media_type: 'CAROUSEL_ALBUM',
        children: { data: [{ media_type: 'IMAGE', media_url: 'https://scontent.cdninstagram.com/1.jpg' }, { media_type: 'IMAGE', media_url: 'https://scontent.cdninstagram.com/2.jpg' }] },
      })
    );
    const [result] = await query(['MARKETING_EDITOR'], [String(doc._id)]);
    expect(result.items.map((item) => item.image_url)).toEqual(['https://scontent.cdninstagram.com/1.jpg', 'https://scontent.cdninstagram.com/2.jpg']);
    expect(new URL(mockFetch.mock.calls[0][1] as string).origin).toBe('https://graph.facebook.com');
  });

  it("falls back to the saved link while it is valid when Meta refuses the token, and says why", async () => {
    const stored = cdn('stored', Date.now() + DAY);
    const doc = await facebookPost(stored);
    mockFetch.mockResolvedValueOnce(reply({ error: { message: 'Error validating access token', code: 190 } }, 400));
    const [result] = await query(['MARKETING_EDITOR'], [String(doc._id)]);
    expect(result).toMatchObject({ source: 'STORED', items: [{ image_url: stored }], error_code: null });
    expect(result.warning).toMatch(/reconnect the account/);
  });

  it('answers META_TOKEN_EXPIRED when the saved link has expired too', async () => {
    const doc = await facebookPost(cdn('stored', Date.now() - DAY));
    mockFetch.mockResolvedValueOnce(reply({ error: { message: 'Error validating access token', code: 190 } }, 400));
    const [result] = await query(['MARKETING_EDITOR'], [String(doc._id)]);
    expect(result).toMatchObject({ error_code: 'META_TOKEN_EXPIRED', items: [], source: null });
  });

  it('answers each post on its own, in the order asked', async () => {
    const doc = await facebookPost(cdn('stored', Date.now() + DAY));
    const linkedin = await SocialPostModel.create({ account_id: String(doc.account_id), platform: 'LINKEDIN', external_id: 'urn:li:share:1', published_at: new Date() });
    mockFetch.mockResolvedValueOnce(reply({}));
    const results = await query(['MARKETING_EDITOR'], [String(linkedin._id), '65f0a1b2c3d4e5f6a7b8c9ff', String(doc._id)]);
    expect(results.map((row) => row.error_code)).toEqual(['PLATFORM_NOT_SUPPORTED', 'NOT_FOUND', 'NO_MEDIA']);
  });
});
