/**
 * Instagram hashtag search against a real database: the account it goes
 * through, the hashtag rules, Meta's 30-hashtags-in-7-days allowance and the
 * cached hashtag id. Only the Graph calls and the app keys are mocked.
 */
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/providers/instagram.hashtags', () => ({ findHashtagId: jest.fn(), hashtagPosts: jest.fn() }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { findHashtagId, hashtagPosts } from '../../providers/instagram.hashtags';
import { socialCredentials } from '../../social.credentials';
import { SocialHashtagSearchModel } from '../../social.hashtag.model';
import { HASHTAG_WEEKLY_LIMIT, normaliseHashtag, searchHashtag } from '../../social.hashtags';
import { socialInboxResolvers } from '../../social.inbox.resolver';
import { SocialAccountModel } from '../../social.model';

const findId = findHashtagId as jest.Mock;
const posts = hashtagPosts as jest.Mock;
const creds = socialCredentials as jest.Mock;
const CREDS = { clientId: 'c', clientSecret: 's', redirectUri: 'r', version: 'v23.0' };
const NOW = new Date('2026-12-10T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const TAG_ID = '17843853986012965';
const POST = { id: '179001', caption: '#runclub', media_type: 'IMAGE', permalink: 'https://instagram.com/p/a', posted_at: new Date('2026-12-09T06:00:00Z'), likes: null, comments: 2 };

const account = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({
    provider: 'FACEBOOK',
    platform: 'INSTAGRAM',
    external_id: String(17_841_400_000_000_000 + Math.floor(Math.random() * 1e6)),
    name: 'Duncit Pune',
    access_token: 'plain-token',
    ...over,
  });

const fillWeek = (accountId: string, count: number, firstAt: Date) =>
  SocialHashtagSearchModel.insertMany(
    Array.from({ length: count }, (_v, i) => ({ account_id: accountId, hashtag: `used${i}`, hashtag_id: `1${i}`, first_at: new Date(firstAt.getTime() + i * 1000), last_at: firstAt }))
  );

beforeEach(() => {
  findId.mockReset().mockResolvedValue(TAG_ID);
  posts.mockReset().mockResolvedValue([POST]);
  creds.mockReset().mockResolvedValue(CREDS);
});

describe('the hashtag', () => {
  it('is read without the #, the spaces around it or capitals, in any script', () => {
    expect(normaliseHashtag('  #RunClub ')).toBe('runclub');
    expect(normaliseHashtag('लखनऊ')).toBe('लखनऊ');
    expect(normaliseHashtag('cafe_2026')).toBe('cafe_2026');
  });

  it.each(['', '#', 'run club', 'run-club', '2026', '##runclub', 'a'.repeat(101)])('refuses %p', (raw) => {
    expect(() => normaliseHashtag(raw)).toThrow(/one hashtag/);
  });
});

describe('a hashtag search', () => {
  it('finds the hashtag, reads its top posts through the first Facebook-connected account and counts one of the 30', async () => {
    const igLogin = await account({ provider: 'INSTAGRAM', name: 'Old login' });
    const fb = await account({ name: 'Duncit Lucknow' });
    const out = await searchHashtag({ hashtag: '#RunClub' }, NOW);
    expect(out).toEqual({
      hashtag: 'runclub',
      hashtag_id: TAG_ID,
      edge: 'TOP',
      account_id: String(fb._id),
      account_name: 'Duncit Lucknow',
      used_this_week: 1,
      weekly_limit: HASHTAG_WEEKLY_LIMIT,
      posts: [{ ...POST, posted_at: '2026-12-09T06:00:00.000Z' }],
    });
    expect(findId).toHaveBeenCalledWith(expect.objectContaining({ external_id: fb.external_id, access_token: 'plain-token' }), CREDS, 'runclub');
    expect(posts).toHaveBeenCalledWith(expect.anything(), CREDS, TAG_ID, 'TOP');
    expect(await SocialHashtagSearchModel.countDocuments({ account_id: String(igLogin._id) })).toBe(0);
  });

  it('goes through an Instagram-login account that later linked Facebook, and reads RECENT posts with an unknown date as null', async () => {
    const linked = await account({ provider: 'INSTAGRAM', meta: { login: 'FACEBOOK' } });
    posts.mockResolvedValue([{ ...POST, posted_at: null }]);
    const out = await searchHashtag({ hashtag: 'runclub', edge: 'RECENT', account_id: String(linked._id) }, NOW);
    expect(out.edge).toBe('RECENT');
    expect(out.posts[0].posted_at).toBeNull();
    expect(posts).toHaveBeenCalledWith(expect.anything(), CREDS, TAG_ID, 'RECENT');
  });

  it('repeats a hashtag searched this week for free, without asking Meta for its id again', async () => {
    const fb = await account();
    const id = String(fb._id);
    await SocialHashtagSearchModel.create({ account_id: id, hashtag: 'runclub', hashtag_id: TAG_ID, first_at: new Date(NOW.getTime() - 2 * DAY), last_at: NOW });
    await fillWeek(id, HASHTAG_WEEKLY_LIMIT - 1, new Date(NOW.getTime() - DAY));
    const out = await searchHashtag({ hashtag: 'runclub', account_id: id }, NOW);
    expect(out.used_this_week).toBe(HASHTAG_WEEKLY_LIMIT);
    expect(findId).not.toHaveBeenCalled();
    const row = await SocialHashtagSearchModel.findOne({ account_id: id, hashtag: 'runclub' }).lean();
    expect(row?.first_at).toEqual(new Date(NOW.getTime() - 2 * DAY));
    expect(row?.last_at).toEqual(NOW);
  });

  it('counts a hashtag afresh once its 7 days are over, keeping the id it already knows', async () => {
    const fb = await account();
    const id = String(fb._id);
    await SocialHashtagSearchModel.create({ account_id: id, hashtag: 'runclub', hashtag_id: TAG_ID, first_at: new Date(NOW.getTime() - 8 * DAY), last_at: NOW });
    const out = await searchHashtag({ hashtag: 'runclub', account_id: id }, NOW);
    expect(out.used_this_week).toBe(1);
    expect(findId).not.toHaveBeenCalled();
    expect((await SocialHashtagSearchModel.findOne({ account_id: id, hashtag: 'runclub' }).lean())?.first_at).toEqual(NOW);
  });

  it('refuses a new hashtag once the 30 are used, saying when the next one frees up, and asks Meta nothing', async () => {
    const fb = await account();
    const id = String(fb._id);
    const oldest = new Date(NOW.getTime() - 3 * DAY);
    await fillWeek(id, HASHTAG_WEEKLY_LIMIT, oldest);
    await expect(searchHashtag({ hashtag: 'newtag', account_id: id }, NOW)).rejects.toThrow(
      `The next one frees up at ${new Date(oldest.getTime() + 7 * DAY).toISOString()}`
    );
    expect(findId).not.toHaveBeenCalled();
    expect(posts).not.toHaveBeenCalled();
  });

  it('does not count hashtags searched more than 7 days ago against the 30', async () => {
    const fb = await account();
    const id = String(fb._id);
    await fillWeek(id, HASHTAG_WEEKLY_LIMIT, new Date(NOW.getTime() - 10 * DAY));
    await expect(searchHashtag({ hashtag: 'newtag', account_id: id }, NOW)).resolves.toMatchObject({ used_this_week: 1 });
  });

  it('says so when Instagram has no such hashtag, and counts nothing', async () => {
    const fb = await account();
    findId.mockResolvedValue(null);
    await expect(searchHashtag({ hashtag: 'zzqqxx', account_id: String(fb._id) }, NOW)).rejects.toThrow('Instagram has no hashtag #zzqqxx.');
    expect(await SocialHashtagSearchModel.countDocuments({ account_id: String(fb._id) })).toBe(0);
  });

  it('needs an account connected through Facebook', async () => {
    await account({ provider: 'INSTAGRAM' });
    await expect(searchHashtag({ hashtag: 'runclub' }, NOW)).rejects.toThrow('Connect one in Social Accounts first.');
  });

  it('refuses an account that is not Facebook-connected, not Instagram, expired, unknown or not an id', async () => {
    const igLogin = await account({ provider: 'INSTAGRAM' });
    const page = await account({ platform: 'FACEBOOK' });
    const off = await account({ status: 'EXPIRED' });
    for (const accountId of [String(igLogin._id), String(page._id), String(off._id), new Types.ObjectId().toHexString()]) {
      await expect(searchHashtag({ hashtag: 'runclub', account_id: accountId }, NOW)).rejects.toThrow('this one is not');
    }
    await expect(searchHashtag({ hashtag: 'runclub', account_id: 'nope' }, NOW)).rejects.toThrow('Pick one of the connected Instagram accounts.');
  });

  it('says so when the app the account came through has no keys', async () => {
    await account();
    creds.mockResolvedValue(null);
    await expect(searchHashtag({ hashtag: 'runclub' }, NOW)).rejects.toThrow('has no keys any more');
  });

  it('is for the Inbox roles only', async () => {
    await account();
    const editor = makeContext({ roles: ['MARKETING_EDITOR'] });
    const outsider = makeContext({ roles: ['CLUB_ADMIN'] });
    await expect(socialInboxResolvers.Query.socialHashtagSearch(undefined, { hashtag: 'runclub' }, editor)).resolves.toMatchObject({ hashtag: 'runclub' });
    expect(() => socialInboxResolvers.Query.socialHashtagSearch(undefined, { hashtag: 'runclub' }, outsider)).toThrow();
  });
});
