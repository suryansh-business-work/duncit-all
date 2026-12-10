/**
 * The Analytics tab's views: the total of the posts that have a view count,
 * and how many do, so a period where none has one reads as unknown — the
 * production bug was an Instagram period showing 0 views while each Reel's
 * own insights had thousands.
 */
import { Types } from 'mongoose';
import { SocialAccountModel, SocialPostModel } from '../../social.model';
import { socialAnalytics } from '../../social.analytics';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);

async function instagram(): Promise<string> {
  const doc = await SocialAccountModel.create({
    provider: 'INSTAGRAM',
    platform: 'INSTAGRAM',
    external_id: new Types.ObjectId().toHexString(),
    name: 'Duncit',
    followers: 1000,
  });
  return String(doc._id);
}

const post = (account_id: string, external_id: string, views: number | null, published_at = hoursAgo(5)) =>
  SocialPostModel.create({ account_id, platform: 'INSTAGRAM', external_id, published_at, likes: 10, views });

describe('socialAnalytics views', () => {
  it('adds up the views it has and says how many posts had one', async () => {
    const id = await instagram();
    await Promise.all([post(id, 'a', 5000), post(id, 'b', 0), post(id, 'c', null), post(id, 'old', 9999, hoursAgo(24 * 40))]);

    const result = await socialAnalytics({ account_ids: [id], days: 30 });

    expect(result.posts).toBe(3);
    expect(result.views).toBe(5000);
    // A counted zero is a count; a null is not.
    expect(result.views_counted).toBe(2);
  });

  it('counts no posts when none has a view count, so the total is unknown', async () => {
    const id = await instagram();
    await Promise.all([post(id, 'a', null), post(id, 'b', null)]);

    const result = await socialAnalytics({ account_ids: [id], days: 7 });

    expect(result.views).toBe(0);
    expect(result.views_counted).toBe(0);
  });
});
