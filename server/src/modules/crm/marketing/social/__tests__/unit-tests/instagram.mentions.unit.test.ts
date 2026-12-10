jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { outboundFetch } from '@utils/outboundFetch';
import { readMention } from '../../providers/instagram.mentions';
import type { SocialAccountHandle } from '../../social.types';

const mockFetch = outboundFetch as jest.Mock;
const CREDS = { clientId: 'c', clientSecret: 's', redirectUri: 'r', version: 'v23.0' };
const viaFacebook = { external_id: '1784140', access_token: 'fb-tok', meta: { login: 'FACEBOOK' } } as unknown as SocialAccountHandle;
const reply = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body), headers: new Headers() });
const urlOf = () => new URL(mockFetch.mock.calls[0][1]);

beforeEach(() => mockFetch.mockReset());

describe('readMention', () => {
  it('reads a caption mention through mentioned_media on our own user node', async () => {
    mockFetch.mockResolvedValue(
      reply({ mentioned_media: { caption: 'Loved it @duncit', media_type: 'IMAGE', permalink: 'https://instagram.com/p/x', timestamp: '2026-12-09T10:00:00+0000', username: 'meera' } })
    );
    await expect(readMention(viaFacebook, CREDS, { media_id: '179', comment_id: '' })).resolves.toEqual({
      username: 'meera',
      text: 'Loved it @duncit',
      permalink: 'https://instagram.com/p/x',
      media_type: 'IMAGE',
      posted_at: new Date('2026-12-09T10:00:00Z'),
    });
    expect(urlOf().origin + urlOf().pathname).toBe('https://graph.facebook.com/v23.0/1784140');
    expect(urlOf().searchParams.get('fields')).toBe('mentioned_media.media_id(179){caption,media_type,permalink,timestamp,username}');
  });

  it('reads a comment mention through mentioned_comment, with its post’s link', async () => {
    mockFetch.mockResolvedValue(reply({ mentioned_comment: { text: '@duncit see you', timestamp: 'not a date', username: 'arjun', media: { permalink: 'https://instagram.com/p/y', media_type: 'VIDEO' } } }));
    await expect(readMention(viaFacebook, CREDS, { media_id: '179', comment_id: '178' })).resolves.toEqual({
      username: 'arjun',
      text: '@duncit see you',
      permalink: 'https://instagram.com/p/y',
      media_type: 'VIDEO',
      posted_at: null,
    });
    expect(urlOf().searchParams.get('fields')).toBe('mentioned_comment.comment_id(178){text,timestamp,username,media{permalink,media_type}}');
  });

  it('answers empty fields when Instagram leaves them out', async () => {
    mockFetch.mockResolvedValue(reply({}));
    await expect(readMention(viaFacebook, CREDS, { media_id: '179', comment_id: '' })).resolves.toEqual({ username: '', text: '', permalink: '', media_type: '', posted_at: null });
    mockFetch.mockResolvedValue(reply({ mentioned_comment: {} }));
    await expect(readMention(viaFacebook, CREDS, { media_id: '179', comment_id: '178' })).resolves.toEqual({ username: '', text: '', permalink: '', media_type: '', posted_at: null });
    mockFetch.mockResolvedValue(reply({}));
    await expect(readMention(viaFacebook, CREDS, { media_id: '179', comment_id: '178' })).resolves.toMatchObject({ text: '' });
  });
});
