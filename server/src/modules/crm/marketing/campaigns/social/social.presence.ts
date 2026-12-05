import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { READERS } from '../../social/providers';
import { DAY_MS, MINUTE_MS, type SocialChannel } from '../campaign.types';
import { INSIGHTS } from './insights';
import type { InsightAccount, Presence } from './insights/insight.types';
import { byAccount, openAccount } from './social.reader';
import { note } from './social.record';
import { MarketingSocialCampaignModel, type PublishedPost, type SocialCampaignDoc } from './socialCampaign.model';

/**
 * Whether the networks still have a campaign's posts. No network tells anybody
 * that a post was deleted, or by whom, so each is asked for the posts it took.
 *
 * Meta answers alike for a post that is gone, one the connection may not see,
 * and one it cannot find in a bad moment. A post is taken for gone only when the
 * same access reads the account's own posts and it is not among them.
 */

/** A post this young may not be everywhere on its network yet. */
const SETTLING_MS = 2 * MINUTE_MS;
/** A story is taken down by itself after a day, which nobody did. */
const STORY_UP_MS = DAY_MS - 60 * MINUTE_MS;

const ageOf = (post: PublishedPost, now: Date): number => now.getTime() - post.published_at.getTime();

const isAskable = (post: PublishedPost, now: Date): boolean => post.external_id !== '' && (post.post_type !== 'STORY' || ageOf(post, now) < STORY_UP_MS);

/** The account's own posts as its network lists them; null when it does not. */
async function listed(channel: SocialChannel, { handle, creds }: InsightAccount): Promise<ReadonlySet<string> | null> {
  try {
    const posts = await READERS[channel].posts(handle, creds);
    return new Set(posts.map((post) => post.external_id));
  } catch (error) {
    logs.server.warn('campaigns', 'social-presence', { error, channel, msg: 'the account could not be read, so a missing post is not called deleted' });
    return null;
  }
}

/** What the network says of one account's posts, each that seems gone made sure of. */
async function presences(channel: SocialChannel, account: InsightAccount, posts: readonly PublishedPost[], now: Date): Promise<(post: PublishedPost) => Presence> {
  const found = await INSIGHTS[channel].lookUp(account, posts);
  const seemsGone = (post: PublishedPost): boolean => found.get(post.external_id) === 'GONE' && ageOf(post, now) >= SETTLING_MS;
  const others = posts.some(seemsGone) ? await listed(channel, account) : null;
  return (post) => {
    if (found.get(post.external_id) === 'THERE') return 'THERE';
    return seemsGone(post) && others?.has(post.external_id) === false ? 'GONE' : 'UNKNOWN';
  };
}

const postOf = (doc: SocialCampaignDoc, { post_id, account_id }: PublishedPost, more: Record<string, unknown> = {}) => ({
  _id: doc._id,
  published: { $elemMatch: { post_id, account_id, ...more } },
});

/** There, or there again: a post taken down can be brought back. */
const BACK = { 'published.$.gone_at': null, 'published.$.acknowledged_at': null, 'published.$.acknowledged_by': null };

const noteThere = (doc: SocialCampaignDoc, post: PublishedPost, now: Date) => note([{ filter: postOf(doc, post), update: { $set: { ...BACK, 'published.$.seen_at': now } } }]);

/** Gone, as of the first time it was noticed. */
async function noteGone(doc: SocialCampaignDoc, post: PublishedPost, now: Date): Promise<void> {
  const noticed = await note([{ filter: postOf(doc, post, { gone_at: null }), update: { $set: { 'published.$.gone_at': now } } }]);
  if (noticed === 0) return;
  const { post_id, account_id } = post;
  logs.server.warn('campaigns', 'social-post-gone', { channel: doc.channel, campaign_id: doc.campaign_id, post_id, account_id, msg: 'a campaign post is no longer on its network' });
}

async function checkAccount(doc: SocialCampaignDoc, accountId: string, posts: readonly PublishedPost[], now: Date): Promise<void> {
  const account = await openAccount(accountId);
  // One that cannot be opened says so on its own page, and nothing is known of its posts.
  if (typeof account === 'string') return;
  const presenceOf = await presences(doc.channel, account, posts, now);
  await inSequence(posts, async (post) => {
    const presence = presenceOf(post);
    if (presence === 'THERE') await noteThere(doc, post, now);
    if (presence === 'GONE') await noteGone(doc, post, now);
  });
}

/** Ask the network whether it still has every post of a campaign. */
export async function checkPosts(doc: SocialCampaignDoc, now: Date): Promise<void> {
  const askable = doc.published.filter((post) => isAskable(post, now));
  await inSequence([...byAccount(askable)], ([accountId, posts]) => checkAccount(doc, accountId, posts, now));
  await note([{ filter: { _id: doc._id }, update: { $set: { checked_at: now } } }]);
}

/** How many posts of each network's campaigns are gone and not yet acknowledged. */
export async function deletedPostCounts(): Promise<{ channel: SocialChannel; count: number }[]> {
  return await MarketingSocialCampaignModel.aggregate<{ channel: SocialChannel; count: number }>([
    { $match: { published: { $elemMatch: { gone_at: { $ne: null }, acknowledged_at: null } } } },
    { $unwind: '$published' },
    { $match: { 'published.gone_at': { $ne: null }, 'published.acknowledged_at': null } },
    { $group: { _id: '$channel', count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, channel: '$_id', count: 1 } },
  ]);
}

/** Somebody has seen every gone post of one network's campaigns, from the sidebar. How many were news is returned. */
export async function acknowledgeChannelDeleted(channel: SocialChannel, userId: string, now = new Date()): Promise<number> {
  const waiting = (await deletedPostCounts()).find((row) => row.channel === channel)?.count ?? 0;
  if (waiting === 0) return 0;
  await MarketingSocialCampaignModel.updateMany(
    { channel, published: { $elemMatch: { gone_at: { $ne: null }, acknowledged_at: null } } },
    { $set: { 'published.$[post].acknowledged_at': now, 'published.$[post].acknowledged_by': userId } },
    { arrayFilters: [{ 'post.gone_at': { $ne: null }, 'post.acknowledged_at': null }], timestamps: false }
  );
  return waiting;
}

/** Somebody has seen which posts of a campaign are gone. They stay marked as gone, and are no longer news. */
export async function acknowledgeDeleted(campaignId: string, userId: string, now = new Date()): Promise<void> {
  await MarketingSocialCampaignModel.updateOne(
    { campaign_id: campaignId },
    { $set: { 'published.$[post].acknowledged_at': now, 'published.$[post].acknowledged_by': userId } },
    { arrayFilters: [{ 'post.gone_at': { $ne: null }, 'post.acknowledged_at': null }], timestamps: false }
  );
}
