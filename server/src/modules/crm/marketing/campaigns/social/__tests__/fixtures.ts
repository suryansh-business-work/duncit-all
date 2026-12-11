import mongoose, { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { ShortLinkClickModel } from '../../../shortLinkClick.model';
import { SocialAccountModel } from '../../../social/social.model';
import { SocialScheduledPostModel } from '../../../social/social.publish.model';
import type { SocialChannel } from '../../campaign.types';
import { MarketingSocialCampaignModel, type CampaignLinkDoc, type PublishedPost, type SocialCampaignDoc } from '../socialCampaign.model';
import { NOW, hoursAgo } from './fakeNetwork';

/** What the suites about campaigns of posts start from. */

/** Every index, built before the first test is timed. */
export const indexesBuilt = () => Promise.all(Object.values(mongoose.models).map((model) => model.init()));

export const IMAGE = { url: 'https://ik.imagekit.io/duncit/post.jpg', type: 'IMAGE' as const };
export const CLIP = { url: 'https://ik.imagekit.io/duncit/clip.mp4', type: 'VIDEO' as const };
/** Other pictures, for a campaign's other posts: the Publishing Guard refuses one picture twice to an account. */
export const PHOTO = { url: 'https://ik.imagekit.io/duncit/photo.jpg', type: 'IMAGE' as const };
export const POSTER = { url: 'https://ik.imagekit.io/duncit/poster.jpg', type: 'IMAGE' as const };

export const person = (...roles: string[]): AuthUser => ({ id: new Types.ObjectId().toHexString(), email: 'm@duncit.com', roles, assigned_city: null, assigned_zones: [] });
export const manager = () => person('MARKETING_MANAGER');
export const editor = () => person('MARKETING_EDITOR');

export const inHours = (hours: number): Date => new Date(Date.now() + hours * 3_600_000);

/** A connected account of a network. */
export async function connected(platform: SocialChannel, over: Record<string, unknown> = {}): Promise<string> {
  const doc = await SocialAccountModel.create({
    provider: platform,
    platform,
    external_id: `${platform}-${new Types.ObjectId().toHexString()}`,
    name: `Duncit ${platform}`,
    followers: 1200,
    ...over,
  });
  return String(doc._id);
}

export const published = (over: Partial<PublishedPost> = {}): PublishedPost => ({
  post_id: new Types.ObjectId().toHexString(),
  account_id: new Types.ObjectId().toHexString(),
  external_id: '111',
  permalink: 'https://instagram.com/p/1',
  text: 'Pets of Pune',
  media_url: IMAGE.url,
  media_type: 'IMAGE',
  post_type: 'FEED',
  published_at: hoursAgo(5),
  figures: {},
  gaps: {},
  read_at: null,
  seen_at: null,
  gone_at: null,
  acknowledged_at: null,
  acknowledged_by: null,
  ...over,
});

/** A tracked link of a campaign's, which nobody has followed. */
export const trackedLink = (over: Partial<CampaignLinkDoc> = {}): CampaignLinkDoc => ({
  short_link_id: new Types.ObjectId().toHexString(),
  url: 'https://duncit.com/pods',
  short_url: 'https://duncit.com/aB3xY9Zq',
  label: 'duncit.com/pods',
  clicks: 0,
  people: 0,
  signups: 0,
  pod_views: 0,
  checkouts: 0,
  bookings: 0,
  payments: 0,
  revenue: 0,
  last_at: null,
  ...over,
});

/** Somebody following a short link. */
export const click = (short_link_id: string | Types.ObjectId, over: Record<string, unknown> = {}) =>
  ShortLinkClickModel.create({
    click_id: new Types.ObjectId().toHexString(),
    code: 'aB3xY9Zq',
    short_link_id,
    clicked_at: hoursAgo(1),
    platform: 'Instagram',
    device_type: 'MOBILE',
    os: 'iOS',
    browser: 'Instagram in-app',
    country: 'IN',
    city: 'Pune',
    ip_hash: null,
    ...over,
  });

let made = 0;

/** A stored campaign, as the suites need it to stand. */
export async function campaignOf(over: Partial<SocialCampaignDoc> = {}): Promise<SocialCampaignDoc> {
  made += 1;
  const doc = await MarketingSocialCampaignModel.create({ campaign_id: `c-${made}-${new Types.ObjectId().toHexString()}`, channel: 'INSTAGRAM', name: 'Diwali dogs', ...over });
  return doc.toObject() as SocialCampaignDoc;
}

export const stored = async (campaignId: string): Promise<SocialCampaignDoc> => {
  const doc = await MarketingSocialCampaignModel.findOne({ campaign_id: campaignId }).lean<SocialCampaignDoc>();
  if (!doc) throw new Error('the campaign is gone');
  return doc;
};

/** A post of a campaign, straight into Publishing. */
export const queued = (campaign_id: string, over: Record<string, unknown> = {}) =>
  SocialScheduledPostModel.create({ text: 'Pets of Pune', media: [IMAGE], media_url: IMAGE.url, media_type: 'IMAGE', status: 'DRAFT', campaign_id, ...over });

export const postsIn = (campaign_id: string) => SocialScheduledPostModel.find({ campaign_id }).sort({ _id: 1 }).lean();

/** What the publisher does to a post: out everywhere it was going, or on some of its accounts only. */
export async function publish(postId: unknown, refused: readonly string[] = []): Promise<void> {
  const post = await SocialScheduledPostModel.findById(postId);
  if (!post) throw new Error('there is no such post');
  for (const target of post.targets) {
    const failed = refused.includes(target.account_id);
    Object.assign(target, failed ? { status: 'FAILED', error: 'The network refused it', attempts: 1 } : { status: 'PUBLISHED', external_id: `net-${target.account_id}`, permalink: 'https://net.work/p', published_at: NOW });
  }
  const outs = post.targets.filter((target) => target.status === 'PUBLISHED').length;
  if (outs === post.targets.length) post.status = 'PUBLISHED';
  else post.status = outs > 0 ? 'PARTIAL' : 'FAILED';
  if (outs > 0) post.published_at = NOW;
  await post.save();
}
