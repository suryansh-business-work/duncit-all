/**
 * A sync and a post's views. Instagram's media list has no view count, so a
 * sync must not wipe the views a post's insights already gave it, and it asks
 * the insights of its newest posts for them. A network whose list does count
 * views still has them written. The network itself is faked.
 */
jest.mock('../../providers', () => ({
  READERS: { INSTAGRAM: { profile: jest.fn(), posts: jest.fn(), comments: jest.fn() } },
}));
jest.mock('../../social.credentials', () => ({ socialCredentials: jest.fn() }));
jest.mock('../../social.ai', () => ({ analyzePendingComments: jest.fn() }));
jest.mock('../../social.dm.sync', () => ({ syncConversations: jest.fn() }));
jest.mock('../../social.chat.score', () => ({ scorePendingChats: jest.fn() }));
jest.mock('../../social.postViews', () => ({ readRecentViews: jest.fn() }));

import { READERS } from '../../providers';
import { analyzePendingComments } from '../../social.ai';
import { socialCredentials } from '../../social.credentials';
import { SocialAccountModel, SocialPostModel } from '../../social.model';
import { readRecentViews } from '../../social.postViews';
import { syncSocialAccount } from '../../social.sync';
import { sealToken } from '../../social.tokens';
import type { FetchedPost } from '../../social.types';

const CREDS = { clientId: 'app', clientSecret: 'shh', redirectUri: 'https://api.test/cb', version: 'v23.0' };
const reader = READERS.INSTAGRAM as unknown as Record<'profile' | 'posts' | 'comments', jest.Mock>;
const PUBLISHED = new Date(Date.now() - 86_400_000);

const fetched = (external_id: string, views: number | null): FetchedPost => ({
  external_id,
  text: 'Pets of Pune',
  media_url: '',
  permalink: `https://instagram.com/p/${external_id}`,
  published_at: PUBLISHED,
  likes: 40,
  comments: 0,
  shares: 0,
  views,
});

async function instagram(): Promise<string> {
  const doc = await SocialAccountModel.create({
    provider: 'INSTAGRAM',
    platform: 'INSTAGRAM',
    external_id: '9001',
    name: 'Duncit',
    access_token: sealToken('ig-token'),
    refresh_token: sealToken(''),
    scopes: ['instagram_basic', 'instagram_manage_insights'],
    meta: { login: 'FACEBOOK' },
  });
  return String(doc._id);
}

const viewsOf = async (account_id: string, external_id: string) => (await SocialPostModel.findOne({ account_id, external_id }).lean())?.views;

beforeEach(() => {
  jest.mocked(socialCredentials).mockResolvedValue(CREDS as never);
  jest.mocked(analyzePendingComments).mockResolvedValue(null as never);
  reader.profile.mockResolvedValue({ name: 'Duncit', handle: 'duncit', avatar_url: '', followers: 120 });
  reader.comments.mockResolvedValue([]);
  jest.mocked(readRecentViews).mockReset().mockResolvedValue(undefined);
});

describe('syncSocialAccount and views', () => {
  it('keeps the views a post already has when the list gives none', async () => {
    const id = await instagram();
    await SocialPostModel.create({ account_id: id, platform: 'INSTAGRAM', external_id: 'reel-1', published_at: PUBLISHED, views: 5000 });
    reader.posts.mockResolvedValue([fetched('reel-1', null), fetched('reel-2', null)]);

    await syncSocialAccount(id);

    expect(await viewsOf(id, 'reel-1')).toBe(5000);
    // A post seen for the first time has no views yet: unknown, not zero.
    expect(await viewsOf(id, 'reel-2')).toBeNull();
    expect((await SocialPostModel.findOne({ account_id: id, external_id: 'reel-1' }).lean())?.likes).toBe(40);
  });

  it('writes the views a list does give', async () => {
    const id = await instagram();
    await SocialPostModel.create({ account_id: id, platform: 'INSTAGRAM', external_id: 'p-1', published_at: PUBLISHED, views: 10 });
    reader.posts.mockResolvedValue([fetched('p-1', 75)]);

    await syncSocialAccount(id);

    expect(await viewsOf(id, 'p-1')).toBe(75);
  });

  it('asks the insights of the posts it read, with the account opened as it was synced', async () => {
    const id = await instagram();
    const posts = [fetched('reel-3', null)];
    reader.posts.mockResolvedValue(posts);

    await syncSocialAccount(id);

    expect(readRecentViews).toHaveBeenCalledWith(
      id,
      'INSTAGRAM',
      {
        handle: expect.objectContaining({ external_id: '9001', access_token: 'ig-token' }),
        scopes: ['instagram_basic', 'instagram_manage_insights'],
        creds: CREDS,
      },
      posts
    );
    expect((await SocialAccountModel.findById(id).lean())?.status).toBe('CONNECTED');
  });

  it('stores what the profile says about itself', async () => {
    const id = await instagram();
    reader.profile.mockResolvedValueOnce({ name: 'Duncit', handle: 'duncit', avatar_url: '', followers: 120, bio: 'Real people.', website: 'https://duncit.com', following: 7, media_count: 37 });
    reader.posts.mockResolvedValue([]);

    await syncSocialAccount(id);

    expect(await SocialAccountModel.findById(id).lean()).toMatchObject({ followers: 120, bio: 'Real people.', website: 'https://duncit.com', following: 7, media_count: 37 });
  });

  it('keeps the stored profile words when a profile read leaves them out', async () => {
    const id = await instagram();
    await SocialAccountModel.updateOne({ _id: id }, { $set: { bio: 'Kept.', media_count: 5 } });
    reader.posts.mockResolvedValue([]);

    await syncSocialAccount(id);

    expect(await SocialAccountModel.findById(id).lean()).toMatchObject({ bio: 'Kept.', media_count: 5, following: null });
  });

  it('asks for none when reading the posts failed', async () => {
    const id = await instagram();
    reader.posts.mockRejectedValue(new Error('rate limited'));

    await syncSocialAccount(id);

    expect(readRecentViews).not.toHaveBeenCalled();
    expect((await SocialAccountModel.findById(id).lean())?.last_error).toBe('rate limited');
  });
});
