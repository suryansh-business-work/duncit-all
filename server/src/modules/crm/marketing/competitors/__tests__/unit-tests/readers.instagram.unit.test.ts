jest.mock('../../../socialIntel/socialIntel.service', () => ({ lookupProfile: jest.fn() }));

import { lookupProfile } from '../../../socialIntel/socialIntel.service';
import type { IntelLookup } from '../../../socialIntel/socialIntel.types';
import type { ReadableSource, ReadOptions } from '../../competitor.types';
import { readInstagram } from '../../readers/instagram.reader';

/** An Instagram account through Business Discovery: what it publishes, and why it can or cannot be read. */

const lookup = lookupProfile as jest.Mock;
const NOW = new Date('2026-12-01T06:00:00Z');
const OPTIONS: ReadOptions = { posts: 12, pages: 3, messages: 100, now: NOW };
const SOURCE: ReadableSource = { id: 's1', kind: 'INSTAGRAM', url: 'https://www.instagram.com/misfits/', handle: 'misfits', social_account_id: '', subject: 'Misfits', city: '' };

const diagnostic = (message: string) => ({ code: 'UNVERIFIABLE_PROFILE', message }) as unknown as IntelLookup['diagnostics'][number];
const answered = (over: Partial<IntelLookup> = {}): IntelLookup => ({
  username: 'misfits',
  status: 'OK',
  profile: { ig_user_id: '1', username: 'misfits', name: 'Misfits India', biography: 'Play more', website: 'https://misfits.in/', profile_picture_url: 'https://cdn/x.jpg', followers: 1000, follows: 5, media_count: 300 },
  media: [
    { id: 'm1', caption: 'Football tonight #play', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/a/', timestamp: '2026-11-30T06:00:00+0000', like_count: 90, comments_count: 10 },
    { id: 'm2', caption: 'Photos', media_type: 'CAROUSEL_ALBUM', media_product_type: 'FEED', permalink: 'https://www.instagram.com/p/b/', timestamp: '2026-11-23T06:00:00+0000', like_count: null, comments_count: null },
  ],
  fields_unavailable: [],
  fetched_at: NOW.toISOString(),
  from_cache: false,
  stale: false,
  diagnostics: [],
  via_account: null,
  ...over,
});

beforeEach(() => lookup.mockReset());

it('answers the profile, its figures and its posts', async () => {
  lookup.mockResolvedValue(answered());
  const read = await readInstagram(SOURCE, OPTIONS);
  expect(lookup).toHaveBeenCalledWith('misfits', { media_limit: 12, now: NOW });
  expect(read).toMatchObject({
    status: 'OK',
    read_by: 'OFFICIAL_API',
    message: '',
    profile: { name: 'Misfits India', bio: 'Play more', picture_url: 'https://cdn/x.jpg', website: 'https://misfits.in/' },
    links: ['https://misfits.in/'],
  });
  expect(read.metrics).toMatchObject({ followers: 1000, posts_total: 300, posts_30d: 2, avg_likes: 90, avg_comments: 10, engagement_rate_pct: 10, formats: 2, video_share_pct: 50 });
  expect(read.items).toEqual([
    expect.objectContaining({ external_id: 'm1', kind: 'VIDEO', media_type: 'REELS', likes: 90, comments: 10, hashtags: ['play'], published_at: new Date('2026-11-30T06:00:00Z') }),
    expect.objectContaining({ external_id: 'm2', kind: 'POST', media_type: 'CAROUSEL_ALBUM', likes: null, comments: null }),
  ]);
});

it('is named by its handle and names no site when it publishes neither', async () => {
  const profile = { ...(answered().profile as NonNullable<IntelLookup['profile']>), name: '', website: '' };
  lookup.mockResolvedValue(answered({ profile, media: [] }));
  expect(await readInstagram(SOURCE, OPTIONS)).toMatchObject({ status: 'OK', profile: { name: 'misfits', website: '' }, links: [], metrics: { followers: 1000, posts_30d: null } });
});

it('is UNREADABLE for an account Instagram lets nobody read, and says so', async () => {
  lookup.mockResolvedValue(answered({ status: 'NOT_READABLE', profile: null, media: [], diagnostics: [diagnostic('Not a business or creator account.')] }));
  expect(await readInstagram(SOURCE, OPTIONS)).toMatchObject({ status: 'UNREADABLE', message: 'Not a business or creator account.', items: [], metrics: { followers: null } });
});

it('is FAILED when Instagram could not be asked', async () => {
  lookup.mockResolvedValue(answered({ status: 'UNAVAILABLE', profile: null, media: [], diagnostics: [] }));
  expect(await readInstagram(SOURCE, OPTIONS)).toMatchObject({ status: 'FAILED', message: '' });
});

it('is PARTIAL, with why, when the read is the last one kept or something is missing', async () => {
  lookup.mockResolvedValue(answered({ status: 'UNAVAILABLE', stale: true, diagnostics: [diagnostic('Instagram asked us to slow down.')] }));
  expect(await readInstagram(SOURCE, OPTIONS)).toMatchObject({ status: 'PARTIAL', message: 'Instagram asked us to slow down.', metrics: { followers: 1000 } });
  lookup.mockResolvedValue(answered({ diagnostics: [diagnostic('Views are not available.')] }));
  expect(await readInstagram(SOURCE, OPTIONS)).toMatchObject({ status: 'PARTIAL', message: 'Views are not available.' });
});
