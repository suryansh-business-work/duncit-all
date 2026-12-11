jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { outboundFetch } from '@utils/outboundFetch';
import { findHashtagId, hashtagPosts } from '../../providers/instagram.hashtags';
import type { SocialAccountHandle } from '../../social.types';

const mockFetch = outboundFetch as jest.Mock;
const CREDS = { clientId: 'c', clientSecret: 's', redirectUri: 'r', version: 'v23.0' };
const account = { provider: 'FACEBOOK', external_id: '1784140', access_token: 'fb-tok', meta: {} } as unknown as SocialAccountHandle;
const reply = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body), headers: new Headers() });
const urlOf = () => new URL(mockFetch.mock.calls[0][1]);

beforeEach(() => mockFetch.mockReset());

describe('findHashtagId', () => {
  it('asks the Facebook Graph for the hashtag as our account and gives its id', async () => {
    mockFetch.mockResolvedValue(reply({ data: [{ id: '17843853986012965' }] }));
    await expect(findHashtagId(account, CREDS, 'runclub')).resolves.toBe('17843853986012965');
    expect(urlOf().origin + urlOf().pathname).toBe('https://graph.facebook.com/v23.0/ig_hashtag_search');
    expect(urlOf().searchParams.get('user_id')).toBe('1784140');
    expect(urlOf().searchParams.get('q')).toBe('runclub');
  });

  it('is null when Instagram knows no such hashtag, or answers with something that is not an id', async () => {
    mockFetch.mockResolvedValueOnce(reply({ data: [] })).mockResolvedValueOnce(reply({})).mockResolvedValueOnce(reply({ data: [{ id: '../me' }] }));
    await expect(findHashtagId(account, CREDS, 'nothing')).resolves.toBeNull();
    await expect(findHashtagId(account, CREDS, 'nothing')).resolves.toBeNull();
    await expect(findHashtagId(account, CREDS, 'nothing')).resolves.toBeNull();
  });
});

describe('hashtagPosts', () => {
  it('reads the top posts with their counts, keeping a hidden like count as unknown rather than 0', async () => {
    mockFetch.mockResolvedValue(
      reply({
        data: [
          { id: '179001', caption: '#runclub Sunday', media_type: 'IMAGE', permalink: 'https://instagram.com/p/a', timestamp: '2026-12-09T06:00:00+0000', like_count: 42, comments_count: 3 },
          { id: '179002', media_type: 'VIDEO', permalink: 'https://instagram.com/p/b', timestamp: 'not a date', comments_count: 0 },
          { id: '179003' },
          { id: 'bad id', caption: 'dropped' },
          { caption: 'no id' },
        ],
      })
    );
    await expect(hashtagPosts(account, CREDS, '17843853986012965', 'TOP')).resolves.toEqual([
      { id: '179001', caption: '#runclub Sunday', media_type: 'IMAGE', permalink: 'https://instagram.com/p/a', posted_at: new Date('2026-12-09T06:00:00Z'), likes: 42, comments: 3 },
      { id: '179002', caption: '', media_type: 'VIDEO', permalink: 'https://instagram.com/p/b', posted_at: null, likes: null, comments: 0 },
      { id: '179003', caption: '', media_type: '', permalink: '', posted_at: null, likes: null, comments: null },
    ]);
    expect(urlOf().origin + urlOf().pathname).toBe('https://graph.facebook.com/v23.0/17843853986012965/top_media');
    expect(urlOf().searchParams.get('user_id')).toBe('1784140');
    expect(urlOf().searchParams.get('limit')).toBe('25');
    expect(urlOf().searchParams.get('fields')).toBe('id,caption,media_type,permalink,timestamp,like_count,comments_count');
  });

  it('reads the last 24 hours from recent_media, and an empty answer as no posts', async () => {
    mockFetch.mockResolvedValue(reply({}));
    await expect(hashtagPosts(account, CREDS, '17843853986012965', 'RECENT')).resolves.toEqual([]);
    expect(urlOf().pathname).toBe('/v23.0/17843853986012965/recent_media');
  });

  it('passes on what the Graph API refused', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: 'Requires instagram_basic permission' } }),
      text: async () => '{"error":{"message":"Requires instagram_basic permission"}}',
      headers: new Headers(),
    });
    await expect(hashtagPosts(account, CREDS, '17843853986012965', 'TOP')).rejects.toThrow(/instagram_basic/);
  });
});
