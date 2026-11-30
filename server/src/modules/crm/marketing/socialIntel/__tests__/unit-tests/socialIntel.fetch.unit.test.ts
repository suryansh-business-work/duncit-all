jest.mock('../../../social/providers/meta', () => ({ ...jest.requireActual('../../../social/providers/meta'), graphGet: jest.fn() }));

import { graphGet } from '../../../social/providers/meta';
import { SocialApiError } from '../../../social/providers/http';
import { fetchProfileWithMedia, isUsername, MAX_SAMPLE } from '../../socialIntel.fetch';

/**
 * A Business Discovery read: only documented fields, bounded paging, one
 * retry without the optional media fields when Meta refuses them, and a
 * later page that fails ends the read with what came before.
 */

const ctx = { igUserId: '17841400', token: 'tok', version: 'v23.0', base: 'https://graph.facebook.com', account: { id: 'a1', handle: 'duncit', provider: 'FACEBOOK' as const } };
const get = graphGet as jest.Mock;

const page = (ids: string[], after = '', profile = true) => ({
  business_discovery: {
    ...(profile ? { id: '99', username: 'LucknowTheatre', name: 'Lucknow Theatre', biography: 'Plays', website: 'javascript:alert(1)', followers_count: 2939, follows_count: 300, media_count: 593, profile_picture_url: 'https://cdn.example/p.jpg' } : {}),
    media: {
      data: ids.map((id) => ({ id, caption: `post ${id}`, media_type: 'IMAGE', permalink: `https://www.instagram.com/p/${id}/`, timestamp: '2026-11-20T10:00:00+0000', like_count: 10 })),
      paging: after ? { cursors: { after } } : {},
    },
  },
});

const fieldsOf = (call: number) => String((get.mock.calls[call]?.[3] as { fields: string }).fields);

describe('fetchProfileWithMedia', () => {
  it('reads the profile and pages through media up to the sample, never more', async () => {
    get.mockResolvedValueOnce(page(Array.from({ length: 25 }, (_v, i) => `a${i}`), 'CURSOR1')).mockResolvedValueOnce(page(['b1', 'b2', 'b3', 'b4', 'b5'], 'CURSOR2', false));
    const read = await fetchProfileWithMedia(ctx, 'lucknowtheatre', 30);
    expect(get).toHaveBeenCalledTimes(2);
    expect(fieldsOf(0)).toContain('business_discovery.username(lucknowtheatre)');
    expect(fieldsOf(0)).toContain('media.limit(25){id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count}');
    expect(fieldsOf(1)).toContain('media.after(CURSOR1).limit(5)');
    expect(read?.media).toHaveLength(30);
    expect(read?.profile).toMatchObject({ ig_user_id: '99', username: 'lucknowtheatre', followers: 2939, website: '', profile_picture_url: 'https://cdn.example/p.jpg' });
    expect(read?.media[0]).toMatchObject({ id: 'a0', like_count: 10, comments_count: null, media_product_type: '' });
    expect(read?.fields_unavailable).toEqual([]);
  });

  it('retries once with the core fields when Meta refuses an optional one, and names what is missing', async () => {
    get.mockRejectedValueOnce(new SocialApiError('Facebook', 400, '(#100) nonexisting field', false, { code: 100 })).mockResolvedValueOnce(page(['a1']));
    const read = await fetchProfileWithMedia(ctx, 'lucknowtheatre', 5);
    expect(fieldsOf(1)).toContain('{id,caption,media_type,permalink,timestamp}');
    expect(read?.fields_unavailable).toEqual(['media_product_type', 'like_count', 'comments_count']);
  });

  it('passes every other refusal of the first page to the caller', async () => {
    get.mockRejectedValueOnce(new SocialApiError('Facebook', 400, 'Invalid user id', false, { code: 110, subcode: 2207013 }));
    await expect(fetchProfileWithMedia(ctx, 'someone', 5)).rejects.toMatchObject({ code: 110, subcode: 2207013 });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('ends with what earlier pages returned when a later page fails', async () => {
    const limit = new SocialApiError('Facebook', 400, 'limit', false, { code: 4 });
    get.mockResolvedValueOnce(page(Array.from({ length: 25 }, (_v, i) => `a${i}`), 'CURSOR1')).mockRejectedValueOnce(limit);
    const read = await fetchProfileWithMedia(ctx, 'lucknowtheatre', 50);
    expect(read?.media).toHaveLength(25);
    expect(read?.partial_error).toBe(limit);
  });

  it('stops paging on a cursor that does not look like one, and caps the sample', async () => {
    get.mockResolvedValueOnce(page(Array.from({ length: 25 }, (_v, i) => `a${i}`), 'bad cursor}{'));
    const read = await fetchProfileWithMedia(ctx, 'lucknowtheatre', 1000);
    expect(get).toHaveBeenCalledTimes(1);
    expect(read?.media).toHaveLength(25);
    expect(MAX_SAMPLE).toBe(100);
  });

  it('returns null when Meta sends no profile, and never calls with an unusable username', async () => {
    get.mockResolvedValueOnce({});
    expect(await fetchProfileWithMedia(ctx, 'lucknowtheatre', 5)).toBeNull();
    expect(await fetchProfileWithMedia(ctx, 'bad){name}', 5)).toBeNull();
    expect(get).toHaveBeenCalledTimes(1);
    expect(isUsername('lucknow.theatre_1')).toBe(true);
    expect(isUsername('Lucknow')).toBe(false);
  });
});
