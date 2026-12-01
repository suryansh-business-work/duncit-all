jest.mock('../../../social/social.credentials', () => ({ ...jest.requireActual('../../../social/social.credentials'), socialCredentials: jest.fn() }));
jest.mock('../../../igLeads/igLead.serper', () => ({ searchPlaces: jest.fn(), searchWeb: jest.fn(), serperReady: jest.fn() }));

import { searchWeb, serperReady } from '../../../igLeads/igLead.serper';
import { socialCredentials } from '../../../social/social.credentials';
import { SocialAccountModel } from '../../../social/social.model';
import { sealToken } from '../../../social/social.tokens';
import type { ReadableSource, ReadOptions } from '../../competitor.types';
import { durationSeconds, readYoutube } from '../../readers/youtube.reader';
import { daysBefore, NOW } from '../fixtures';

/** A YouTube channel: by the Data API through one of our own channels, else only what Google shows. */

const OPTIONS: ReadOptions = { posts: 80, pages: 3, messages: 100, now: NOW };
const source = (handle: string): ReadableSource => ({ id: 's1', kind: 'YOUTUBE', url: `https://www.youtube.com/${handle}`, handle, social_account_id: '', subject: 'Misfits', city: '' });
const api = jest.fn();
const realFetch = globalThis.fetch;

/** The Data API, each path answering what the test says. */
const serve = (routes: Record<string, unknown>) =>
  api.mockImplementation(async (url: string | URL) => {
    const path = new URL(String(url)).pathname.replace('/youtube/v3', '');
    return Response.json(routes[path] ?? {});
  });
const asked = (path: string): URLSearchParams[] => api.mock.calls.map(([url]) => new URL(String(url))).filter((url) => url.pathname.endsWith(path)).map((url) => url.searchParams);

const CHANNEL = {
  snippet: { title: 'Misfits TV', description: 'Games', thumbnails: { default: { url: 'https://yt/i.jpg' } } },
  statistics: { subscriberCount: '12000', videoCount: '340' },
  contentDetails: { relatedPlaylists: { uploads: 'UU1' } },
};
const video = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  snippet: { title: `Video ${id}`, description: 'Play #games', publishedAt: daysBefore(3).toISOString() },
  statistics: { viewCount: '1000', likeCount: '50', commentCount: '10' },
  contentDetails: { duration: 'PT10M' },
  ...over,
});

const connect = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({ provider: 'YOUTUBE', platform: 'YOUTUBE', external_id: 'UCours', name: 'Duncit', access_token: sealToken('our-token'), refresh_token: sealToken('refresh'), status: 'CONNECTED', ...over });

beforeAll(() => {
  process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret';
  globalThis.fetch = api as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});
beforeEach(() => {
  api.mockReset();
  (socialCredentials as jest.Mock).mockReset().mockResolvedValue({ client_id: 'id', client_secret: 'secret' });
  (serperReady as jest.Mock).mockReset().mockResolvedValue(true);
  (searchWeb as jest.Mock).mockReset().mockResolvedValue([]);
});

describe('with one of our channels connected', () => {
  it('reads a channel by its name, with its newest videos and their numbers', async () => {
    await connect();
    serve({
      '/channels': { items: [CHANNEL] },
      '/playlistItems': { items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: {} }, { contentDetails: { videoId: 'b' } }, {}] },
      '/videos': { items: [video('a'), video('b', { contentDetails: { duration: 'PT3M' }, statistics: { viewCount: '3000' } })] },
    });
    const read = await readYoutube(source('@misfits'), OPTIONS);
    expect(read).toMatchObject({ status: 'OK', read_by: 'OFFICIAL_API', message: '', profile: { name: 'Misfits TV', bio: 'Games', picture_url: 'https://yt/i.jpg' } });
    expect(read.metrics).toMatchObject({ followers: 12_000, posts_total: 340, avg_views: 2000, avg_likes: 50, avg_comments: 10, formats: 2, video_share_pct: 100, days_since_last_post: 3 });
    expect(read.items).toEqual([
      expect.objectContaining({ external_id: 'a', kind: 'VIDEO', media_type: 'VIDEO', views: 1000, likes: 50, url: 'https://www.youtube.com/watch?v=a', hashtags: ['games'] }),
      expect.objectContaining({ external_id: 'b', media_type: 'SHORT', views: 3000, likes: null, comments: null }),
    ]);
    expect(asked('/channels')[0]?.get('forHandle')).toBe('@misfits');
    expect(asked('/playlistItems')[0]?.get('maxResults')).toBe('50');
    expect(asked('/videos')[0]?.get('id')).toBe('a,b');
    expect(api.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer our-token' });
  });

  it('reads a channel by its id, asking for as many videos as are kept', async () => {
    await connect();
    serve({ '/channels': { items: [CHANNEL] }, '/playlistItems': {} });
    const read = await readYoutube(source('UCabcdefghijklmnopqrstuv'), { ...OPTIONS, posts: 10 });
    expect(asked('/channels')[0]?.get('id')).toBe('UCabcdefghijklmnopqrstuv');
    expect(asked('/channels')[0]?.has('forHandle')).toBe(false);
    expect(asked('/playlistItems')[0]?.get('maxResults')).toBe('10');
    expect(asked('/videos')).toHaveLength(0);
    expect(read).toMatchObject({ status: 'OK', items: [], metrics: { followers: 12_000, posts_30d: null } });
  });

  it('says when a channel hides its subscribers, leaving them unknown', async () => {
    await connect();
    serve({ '/channels': { items: [{ ...CHANNEL, statistics: { hiddenSubscriberCount: true, subscriberCount: '0' } }] } });
    expect(await readYoutube(source('@misfits'), OPTIONS)).toMatchObject({ status: 'PARTIAL', message: 'This channel hides its subscriber count.', metrics: { followers: null, posts_total: null } });
  });

  it('fills in what a channel and a video leave out', async () => {
    await connect();
    serve({ '/channels': { items: [{}] } });
    expect(await readYoutube(source('@misfits'), OPTIONS)).toMatchObject({ status: 'OK', profile: { name: '', bio: '', picture_url: '' }, metrics: { followers: null } });
    expect(asked('/playlistItems')).toHaveLength(0);
    serve({ '/channels': { items: [CHANNEL] }, '/playlistItems': { items: [{ contentDetails: { videoId: 'a' } }] }, '/videos': { items: [{ id: 'a' }] } });
    expect((await readYoutube(source('@misfits'), OPTIONS)).items[0]).toMatchObject({ title: '', text: '', media_type: 'VIDEO', published_at: null, views: null });
    serve({ '/channels': { items: [CHANNEL] }, '/playlistItems': { items: [{ contentDetails: { videoId: 'a' } }] } });
    expect((await readYoutube(source('@misfits'), OPTIONS)).items).toEqual([]);
  });

  it('is UNREADABLE when there is no such channel, and fails in YouTube’s own words', async () => {
    await connect();
    serve({ '/channels': {} });
    expect(await readYoutube(source('@nobody'), OPTIONS)).toMatchObject({ status: 'UNREADABLE', message: 'YouTube has no public channel under this name.' });
    api.mockImplementation(async () => Response.json({ error: { message: 'Quota exceeded' } }, { status: 403 }));
    await expect(readYoutube(source('@misfits'), OPTIONS)).rejects.toThrow('Quota exceeded');
  });
});

describe('with none connected', () => {
  const hit = { link: 'https://www.youtube.com/@misfits', title: 'Misfits - YouTube', snippet: '12K subscribers' };

  it('keeps what Google shows, and says what to connect', async () => {
    (searchWeb as jest.Mock).mockResolvedValue([hit]);
    const read = await readYoutube(source('@misfits'), OPTIONS);
    expect(read).toMatchObject({ status: 'PARTIAL', read_by: 'WEB_SEARCH', message: expect.stringContaining('Connect a YouTube channel'), metrics: { followers: 12_000 } });
    expect(api).not.toHaveBeenCalled();
  });

  it('says what was wrong when Google shows nothing', async () => {
    expect(await readYoutube(source('@misfits'), OPTIONS)).toMatchObject({ status: 'UNREADABLE', message: 'Google shows nothing public from this account.' });
  });

  it('is the same when the channel is expired or its app has no keys', async () => {
    (searchWeb as jest.Mock).mockResolvedValue([hit]);
    await connect({ status: 'EXPIRED' });
    expect((await readYoutube(source('@misfits'), OPTIONS)).read_by).toBe('WEB_SEARCH');
    await connect({ external_id: 'UCtwo' });
    (socialCredentials as jest.Mock).mockResolvedValue(null);
    expect((await readYoutube(source('@misfits'), OPTIONS)).read_by).toBe('WEB_SEARCH');
    expect(api).not.toHaveBeenCalled();
  });
});

describe('how long a video is', () => {
  it.each([
    ['PT45S', 45],
    ['PT3M', 180],
    ['PT1H2M3S', 3723],
    ['P1DT1S', 86_401],
    ['PT', 0],
    ['', 0],
    ['three minutes', 0],
  ])('%s is %i seconds', (raw, seconds) => {
    expect(durationSeconds(raw)).toBe(seconds);
  });
});
