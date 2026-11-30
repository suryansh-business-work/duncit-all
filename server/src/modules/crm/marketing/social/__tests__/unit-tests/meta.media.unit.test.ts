/**
 * Reading one post's pictures and videos live from the Graph API: Facebook
 * attachments (an album's sub-attachments, each photo's largest rendition,
 * each video's file and length), Instagram media and carousel children, on the
 * Graph host that honours the account's token. The outbound fetch is faked;
 * every URL and mapped field is asserted.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));

import { logs } from '@observability/log';
import { outboundFetch } from '@utils/outboundFetch';
import type { SocialAccountHandle } from '../../social.types';
import { isGraphId, MAX_POST_MEDIA, readPostMedia } from '../../providers/meta.media';

const mockFetch = outboundFetch as jest.Mock;
const CREDS = { clientId: 'app', clientSecret: 'shh', redirectUri: 'https://api.duncit.test/cb', version: 'v23.0' };

const handle = (platform: 'FACEBOOK' | 'INSTAGRAM', over: Partial<SocialAccountHandle> = {}): SocialAccountHandle => ({
  provider: platform,
  platform,
  external_id: '1001',
  handle: 'duncit',
  access_token: 'page-token',
  refresh_token: '',
  meta: {},
  ...over,
});

const reply = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body, headers: new Headers() });
const queue = (...bodies: unknown[]) => {
  for (const body of bodies) mockFetch.mockResolvedValueOnce(reply(body));
};
const urlOf = (call: number) => new URL(mockFetch.mock.calls[call][1] as string);

const photo = (id: string, src: string, width = 720, height = 900) => ({ media_type: 'photo', type: 'photo', media: { image: { src, width, height } }, target: { id } });

beforeEach(() => {
  mockFetch.mockReset();
  (logs.server.warn as jest.Mock).mockClear();
});

describe('isGraphId', () => {
  it.each(['1001', '1001_2002'])('accepts a Graph id %s', (id) => expect(isGraphId(id)).toBe(true));
  it.each(['', '../me', '1001?fields=x', 'abc', '1_2_3', '1'.repeat(33)])('refuses %p', (id) => expect(isGraphId(id)).toBe(false));
});

describe('readPostMedia — Facebook', () => {
  it('reads the attachments with the Page token and upgrades each photo to its largest rendition', async () => {
    queue(
      { attachments: { data: [photo('501', 'https://scontent.xx.fbcdn.net/small.jpg')] } },
      {
        501: {
          images: [
            { source: 'https://scontent.xx.fbcdn.net/720.jpg', width: 720, height: 900 },
            { source: 'https://scontent.xx.fbcdn.net/1440.jpg', width: 1440, height: 1800 },
          ],
        },
      }
    );
    const items = await readPostMedia(handle('FACEBOOK'), '1001_2002', CREDS);
    expect(items).toEqual([
      { index: 0, type: 'IMAGE', image_url: 'https://scontent.xx.fbcdn.net/1440.jpg', video_url: '', width: 1440, height: 1800, duration_seconds: null },
    ]);
    const post = urlOf(0);
    expect(`${post.origin}${post.pathname}`).toBe('https://graph.facebook.com/v23.0/1001_2002');
    expect(post.searchParams.get('access_token')).toBe('page-token');
    expect(post.searchParams.get('fields')).toBe('attachments{media_type,type,media,target,subattachments{media_type,type,media,target}}');
    const nodes = urlOf(1);
    expect(nodes.pathname).toBe('/v23.0/');
    expect(nodes.searchParams.get('ids')).toBe('501');
    expect(nodes.searchParams.get('fields')).toBe('images');
  });

  it("lists an album's photos in order, never the album itself, and leaves out pieces without a picture", async () => {
    queue(
      {
        attachments: {
          data: [
            {
              media_type: 'album',
              type: 'album',
              media: { image: { src: 'https://scontent.xx.fbcdn.net/cover.jpg' } },
              subattachments: { data: [photo('601', 'https://scontent.xx.fbcdn.net/a.jpg'), { type: 'share' }, photo('602', 'https://scontent.xx.fbcdn.net/b.jpg')] },
            },
          ],
        },
      },
      {}
    );
    const items = await readPostMedia(handle('FACEBOOK'), '1001_2002', CREDS);
    expect(items.map((item) => [item.index, item.image_url])).toEqual([
      [0, 'https://scontent.xx.fbcdn.net/a.jpg'],
      [1, 'https://scontent.xx.fbcdn.net/b.jpg'],
    ]);
    expect(urlOf(1).searchParams.get('ids')).toBe('601,602');
  });

  it("reads a video's file, length and preferred cover", async () => {
    queue(
      { attachments: { data: [{ media_type: 'video', type: 'video_inline', media: { image: { src: 'https://scontent.xx.fbcdn.net/still.jpg', width: 720, height: 1280 } }, target: { id: '901' } }] } },
      {
        901: {
          source: 'https://video.xx.fbcdn.net/reel.mp4',
          length: 31.5,
          thumbnails: { data: [{ uri: 'https://scontent.xx.fbcdn.net/t1.jpg', is_preferred: false }, { uri: 'https://scontent.xx.fbcdn.net/t2.jpg', width: 1080, height: 1920, is_preferred: true }] },
        },
      }
    );
    const items = await readPostMedia(handle('FACEBOOK'), '1001_2002', CREDS);
    expect(items).toEqual([
      { index: 0, type: 'VIDEO', image_url: 'https://scontent.xx.fbcdn.net/t2.jpg', video_url: 'https://video.xx.fbcdn.net/reel.mp4', width: 1080, height: 1920, duration_seconds: 31.5 },
    ]);
    expect(urlOf(1).searchParams.get('fields')).toBe('source,length,thumbnails{uri,width,height,is_preferred}');
  });

  it('keeps the attachment links when the larger renditions cannot be read, and logs why', async () => {
    mockFetch
      .mockResolvedValueOnce(reply({ attachments: { data: [photo('501', 'https://scontent.xx.fbcdn.net/small.jpg'), { media_type: 'video', media: { source: 'https://video.xx.fbcdn.net/v.mp4', image: { src: 'https://scontent.xx.fbcdn.net/c.jpg' } }, target: { id: '902' } }] } }))
      .mockResolvedValueOnce(reply({ error: { message: 'Unsupported get request', code: 100 } }, 400))
      .mockResolvedValueOnce(reply({ error: { message: 'Unsupported get request', code: 100 } }, 400));
    const items = await readPostMedia(handle('FACEBOOK'), '1001_2002', CREDS);
    expect(items.map((item) => [item.type, item.image_url, item.video_url])).toEqual([
      ['IMAGE', 'https://scontent.xx.fbcdn.net/small.jpg', ''],
      ['VIDEO', 'https://scontent.xx.fbcdn.net/c.jpg', 'https://video.xx.fbcdn.net/v.mp4'],
    ]);
    expect(logs.server.warn).toHaveBeenCalledTimes(2);
  });

  it('never asks for a rendition by a target id that is not a Graph id, keeping the attachment link', async () => {
    queue({ attachments: { data: [photo('../me', 'https://scontent.xx.fbcdn.net/small.jpg')] } });
    const [piece] = await readPostMedia(handle('FACEBOOK'), '1001_2002', CREDS);
    expect(piece.image_url).toBe('https://scontent.xx.fbcdn.net/small.jpg');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('answers no pieces for a status with no attachment, without a second call', async () => {
    queue({});
    await expect(readPostMedia(handle('FACEBOOK'), '1001_2002', CREDS)).resolves.toEqual([]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('keeps at most MAX_POST_MEDIA pieces', async () => {
    const many = Array.from({ length: MAX_POST_MEDIA + 5 }, (_, i) => photo(`${700 + i}`, `https://scontent.xx.fbcdn.net/${i}.jpg`));
    queue({ attachments: { data: [{ media_type: 'album', subattachments: { data: many } }] } }, {});
    expect(await readPostMedia(handle('FACEBOOK'), '1001_2002', CREDS)).toHaveLength(MAX_POST_MEDIA);
  });

  it('never puts a malformed id into a request path', async () => {
    await expect(readPostMedia(handle('FACEBOOK'), '../me/accounts', CREDS)).resolves.toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("surfaces Meta's own refusal of the post read", async () => {
    mockFetch.mockResolvedValueOnce(reply({ error: { message: 'Error validating access token', code: 190 } }, 400));
    await expect(readPostMedia(handle('FACEBOOK'), '1001_2002', CREDS)).rejects.toMatchObject({ name: 'SocialApiError', expired: true });
  });
});

describe('readPostMedia — Instagram', () => {
  it('reads an image on graph.facebook.com for an account connected through Facebook Login', async () => {
    queue({ id: '1789', media_type: 'IMAGE', media_url: 'https://scontent.cdninstagram.com/i.jpg' });
    const items = await readPostMedia(handle('INSTAGRAM', { meta: { login: 'FACEBOOK' } }), '1789', CREDS);
    expect(items).toEqual([{ index: 0, type: 'IMAGE', image_url: 'https://scontent.cdninstagram.com/i.jpg', video_url: '', width: null, height: null, duration_seconds: null }]);
    const url = urlOf(0);
    expect(url.origin).toBe('https://graph.facebook.com');
    expect(url.searchParams.get('fields')).toBe('id,media_type,media_url,thumbnail_url,children{id,media_type,media_url,thumbnail_url}');
  });

  it('reads on graph.instagram.com for an account from the retired Instagram Login', async () => {
    queue({ id: '1789', media_type: 'IMAGE', media_url: 'https://scontent.cdninstagram.com/i.jpg' });
    await readPostMedia(handle('INSTAGRAM'), '1789', CREDS);
    expect(urlOf(0).origin).toBe('https://graph.instagram.com');
  });

  it("lists a carousel's children, a video child as its cover and file", async () => {
    queue({
      id: '1789',
      media_type: 'CAROUSEL_ALBUM',
      children: {
        data: [
          { id: 'c1', media_type: 'IMAGE', media_url: 'https://scontent.cdninstagram.com/1.jpg' },
          { id: 'c2', media_type: 'VIDEO', media_url: 'https://scontent.cdninstagram.com/2.mp4', thumbnail_url: 'https://scontent.cdninstagram.com/2.jpg' },
        ],
      },
    });
    const items = await readPostMedia(handle('INSTAGRAM', { provider: 'FACEBOOK' }), '1789', CREDS);
    expect(items.map((item) => [item.index, item.type, item.image_url, item.video_url])).toEqual([
      [0, 'IMAGE', 'https://scontent.cdninstagram.com/1.jpg', ''],
      [1, 'VIDEO', 'https://scontent.cdninstagram.com/2.jpg', 'https://scontent.cdninstagram.com/2.mp4'],
    ]);
  });

  it('keeps the cover of a reel whose file Meta withholds (licensed music)', async () => {
    queue({ id: '1789', media_type: 'VIDEO', thumbnail_url: 'https://scontent.cdninstagram.com/cover.jpg' });
    const [reel] = await readPostMedia(handle('INSTAGRAM', { provider: 'FACEBOOK' }), '1789', CREDS);
    expect(reel).toMatchObject({ type: 'VIDEO', image_url: 'https://scontent.cdninstagram.com/cover.jpg', video_url: '' });
  });
});
