import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { cacheGet, cacheSet } from '@config/redis';
import { MINUTE_MS } from '../campaigns/campaign.types';
import type { Reading } from '../campaigns/social/insights/insight.types';
import { engagementRate, figuresView, foremost, newer, whyMissing } from '../campaigns/social/social.figures';
import { readAccountPosts, today, type AskedPost } from '../campaigns/social/social.reader';
import { MarketingSocialCampaignModel, type SocialCampaignDoc } from '../campaigns/social/socialCampaign.model';
import { SocialPostInsightModel, type SocialPostInsightDoc } from '../campaigns/social/socialPostInsight.model';
import { SocialAccountModel, SocialPostModel } from './social.model';
import { SocialScheduledPostModel } from './social.publish.model';
import { recordPostViews } from './social.postViews';
import type { SocialPlatform } from './social.types';

/**
 * How one post did, in its networks' own figures. The network is asked when
 * somebody looks, unless it was asked a short while ago, and what it gave is
 * kept as that day's snapshot, the same ones a campaign keeps of its posts.
 * What cannot be read now is shown as it was last read, with the reason.
 */

export interface PostInsightsArgs {
  kind: 'PLANNED' | 'PUBLISHED';
  id: string;
  refresh?: boolean | null;
}

/** How old figures may be before the network is asked again: by itself, and when somebody asks for it. */
const LOOK_MS = 15 * MINUTE_MS;
const REFRESH_MS = MINUTE_MS;

/** A post on one account it is out on. */
interface OutPost extends AskedPost {
  account_id: string;
  platform: SocialPlatform;
  permalink: string;
  campaign_id: string;
}

function notFound(): never {
  throw new GraphQLError('Post not found', { extensions: { code: 'NOT_FOUND' } });
}

/** By account, when a campaign noticed that one of its posts is gone. */
async function goneSince(campaign_id: string, postId: string): Promise<Map<string, Date | null>> {
  const doc = campaign_id ? await MarketingSocialCampaignModel.findOne({ campaign_id }).select('published').lean<Pick<SocialCampaignDoc, 'published'>>() : null;
  const mine = (doc?.published ?? []).filter((one) => one.post_id === postId);
  return new Map(mine.map((one) => [one.account_id, one.gone_at ?? null]));
}

/** A post written in Duncit, on every account that took it. */
async function writtenHere(id: string): Promise<OutPost[]> {
  const doc = isValidObjectId(id) ? await SocialScheduledPostModel.findById(id).lean() : null;
  if (!doc) notFound();
  const campaign_id = doc.campaign_id ?? '';
  const gone = await goneSince(campaign_id, id);
  return doc.targets
    .filter((target) => target.status === 'PUBLISHED')
    .map((target) => ({
      account_id: target.account_id,
      platform: target.platform,
      external_id: target.external_id ?? '',
      permalink: target.permalink ?? '',
      published_at: target.published_at ?? doc.published_at ?? doc.updated_at,
      post_type: doc.post_type ?? 'FEED',
      media_type: doc.media_type ?? null,
      gone_at: gone.get(target.account_id) ?? null,
      campaign_id,
    }));
}

/** A post read back from a network. What kind of media it has is the network's to know. */
async function readBack(id: string): Promise<OutPost[]> {
  const doc = isValidObjectId(id) ? await SocialPostModel.findById(id).lean() : null;
  if (!doc) notFound();
  const { account_id, platform, external_id, published_at } = doc;
  return [{ account_id, platform, external_id, published_at, permalink: doc.permalink ?? '', post_type: 'FEED', media_type: null, gone_at: null, campaign_id: '' }];
}

const gaveFigures = (reading: Reading): boolean => Object.keys(reading.figures).length > 0;

/** An answer with no figures in it, kept so a network that gives none is not asked by everybody who looks. */
interface Refusal {
  at: number;
  reading: Reading;
}

const refusalKey = ({ account_id, external_id }: OutPost): string => `social:post-insights:v1:${account_id}:${external_id}`;

async function ask(post: OutPost, now: Date): Promise<Reading> {
  const readingOf = await readAccountPosts(post.platform, post.account_id, [post], now);
  const reading = readingOf(post);
  if (!gaveFigures(reading)) await cacheSet(refusalKey(post), { at: now.getTime(), reading } satisfies Refusal, LOOK_MS / 1000);
  return reading;
}

/** The day's last read of it. One a campaign already keeps stays that campaign's. */
async function keep({ account_id, external_id, platform, campaign_id }: OutPost, { figures, gaps }: Reading, now: Date): Promise<void> {
  await SocialPostInsightModel.updateOne(
    { account_id, external_id, day: today(now) },
    { $set: { platform, figures, gaps, read_at: now }, $setOnInsert: { campaign_id } },
    { upsert: true }
  );
  await recordPostViews(account_id, external_id, figures);
}

interface Latest {
  reading: Reading;
  read_at: Date | null;
  read_error: string;
}

/** What the network says now, over what was known of the post before. */
async function readAgain(post: OutPost, last: SocialPostInsightDoc | null, read: Reading, now: Date): Promise<Latest> {
  const reading = last ? newer(last, read) : read;
  if (gaveFigures(read)) {
    await keep(post, reading, now);
    return { reading, read_at: now, read_error: '' };
  }
  // With nothing known before, every figure says for itself why it is missing.
  if (!last) return { reading, read_at: null, read_error: '' };
  return { reading, read_at: last.read_at, read_error: whyMissing(post.platform, foremost(Object.values(read.gaps))) };
}

/** The last read of a post, or a new one when that is too old. */
async function latestOf(post: OutPost, maxAge: number, now: Date): Promise<Latest> {
  const { account_id, external_id } = post;
  const isRecent = (at: number): boolean => now.getTime() - at < maxAge;
  // An account's own days are kept without a post's id, so a post without one has no reads.
  const last = external_id ? await SocialPostInsightModel.findOne({ account_id, external_id }).sort({ day: -1 }).lean<SocialPostInsightDoc>() : null;
  if (last && isRecent(last.read_at.getTime())) return { reading: last, read_at: last.read_at, read_error: '' };
  const refusal = await cacheGet<Refusal>(refusalKey(post));
  const read = refusal && isRecent(refusal.at) ? refusal.reading : await ask(post, now);
  return readAgain(post, last, read, now);
}

async function accountNames(posts: readonly OutPost[]): Promise<Map<string, string>> {
  const ids = posts.map((post) => post.account_id).filter((id) => isValidObjectId(id));
  const rows = await SocialAccountModel.find({ _id: { $in: ids } }).select('name').lean();
  return new Map(rows.map((row) => [String(row._id), row.name ?? '']));
}

/** By account, the post as the account's sync read it back. */
async function syncedIds(posts: readonly OutPost[]): Promise<Map<string, string>> {
  const known = posts.filter((post) => post.external_id).map(({ account_id, external_id }) => ({ account_id, external_id }));
  const rows = known.length > 0 ? await SocialPostModel.find({ $or: known }).select('account_id').lean() : [];
  return new Map(rows.map((row) => [row.account_id, String(row._id)]));
}

const iso = (value: Date | null): string | null => value?.toISOString() ?? null;

/** One entry per account the post is out on, each read from its own network; none before it is out. */
export async function socialPostInsights({ kind, id, refresh }: PostInsightsArgs, now = new Date()) {
  const posts = kind === 'PLANNED' ? await writtenHere(id) : await readBack(id);
  const maxAge = refresh ? REFRESH_MS : LOOK_MS;
  const [names, synced] = await Promise.all([accountNames(posts), syncedIds(posts)]);
  return Promise.all(
    posts.map(async (post) => {
      const { reading, read_at, read_error } = await latestOf(post, maxAge, now);
      return {
        account_id: post.account_id,
        account_name: names.get(post.account_id) ?? '',
        platform: post.platform,
        permalink: post.permalink,
        published_at: iso(post.published_at),
        synced_post_id: synced.get(post.account_id) ?? null,
        deleted_at: iso(post.gone_at),
        read_at: iso(read_at),
        read_error,
        engagement_rate: engagementRate(reading.figures),
        figures: figuresView(post.platform, 'post', reading, [reading]),
      };
    })
  );
}
