import { isValidObjectId } from 'mongoose';
import { fromZonedTime } from 'date-fns-tz';
import { appFormat, getAppTimeZone, startOfAppDay } from '@utils/app-time';
import { inSequence } from '@utils/in-sequence';
import { READERS } from '../../social/providers';
import { socialCredentials } from '../../social/social.credentials';
import { SocialAccountModel } from '../../social/social.model';
import { freshHandle, type AccountWithTokens } from '../../social/social.sync';
import { DAY_MS, MINUTE_MS, type SocialChannel } from '../campaign.types';
import { INSIGHTS } from './insights';
import type { InsightAccount, InsightDay, MetricGap, Needs, Reading } from './insights/insight.types';
import { gapOf, metricsOf, missing, whole } from './insights/reading';
import { addUp, newer } from './social.figures';
import { note } from './social.record';
import { MarketingSocialCampaignModel, type PublishedPost, type SocialCampaignDoc } from './socialCampaign.model';
import { SocialPostInsightModel } from './socialPostInsight.model';

/**
 * Asking the networks. An account is opened with its own sealed access, its
 * network's insights API is asked, and what came back is kept: on the campaign,
 * and as that day's snapshot. An account that cannot be read says why and never
 * stops another.
 */

export async function openAccount(accountId: string): Promise<InsightAccount | MetricGap> {
  const doc = isValidObjectId(accountId) ? await SocialAccountModel.findById(accountId).select('+access_token +refresh_token').lean<AccountWithTokens>() : null;
  if (!doc) return 'DISCONNECTED';
  if (doc.status === 'EXPIRED') return 'RECONNECT';
  const creds = await socialCredentials(doc.provider, doc.env_entry_id);
  if (!creds) return 'NOT_CONFIGURED';
  try {
    return { handle: await freshHandle(doc, READERS[doc.platform], creds), scopes: doc.scopes ?? [], creds };
  } catch (error) {
    return gapOf(error);
  }
}

const allMissing = (needs: Needs, gap: MetricGap): Reading => whole(missing(metricsOf(needs), gap), metricsOf(needs));

/**
 * A network that has only just taken a post may answer for its figures as if
 * there were no such post. Only one known to be gone (social.presence.ts) is
 * said to be.
 */
function notYet({ figures, gaps }: Reading): Reading {
  return { figures, gaps: Object.fromEntries(Object.entries(gaps).map(([metric, gap]) => [metric, gap === 'POST_NOT_FOUND' ? 'NOT_YET' : gap])) };
}

/** What has to be known of a post to ask its network about it. */
export type AskedPost = Pick<PublishedPost, 'external_id' | 'published_at' | 'post_type' | 'media_type' | 'gone_at'>;

/** What one account's network says of these posts, by its own id of each. One that is gone is not asked about. */
export async function readAccountPosts(channel: SocialChannel, accountId: string, posts: readonly AskedPost[], now: Date): Promise<(post: AskedPost) => Reading> {
  const needs = INSIGHTS[channel].post;
  const known = posts.filter((post) => post.external_id && !post.gone_at);
  const account = known.length > 0 ? await openAccount(accountId) : 'NO_POST_ID';
  const readings = typeof account === 'string' ? null : await INSIGHTS[channel].readPostInsights(account, known, now);
  return (post) => {
    if (post.gone_at) return allMissing(needs, 'POST_NOT_FOUND');
    if (post.external_id && typeof account === 'string') return allMissing(needs, account);
    const reading = readings?.get(post.external_id);
    return reading ? notYet(reading) : allMissing(needs, 'NO_POST_ID');
  };
}

export const today = (now: Date): string => appFormat(now, 'yyyy-MM-dd');

interface Snapshot {
  account_id: string;
  platform: SocialChannel;
  external_id: string;
  campaign_id: string;
  day: string;
  reading: Reading;
  now: Date;
}

async function keep(snapshots: readonly Snapshot[]): Promise<void> {
  if (snapshots.length === 0) return;
  await SocialPostInsightModel.bulkWrite(
    snapshots.map(({ account_id, external_id, day, reading, now, ...rest }) => ({
      updateOne: { filter: { account_id, external_id, day }, update: { $set: { ...rest, ...reading, read_at: now } }, upsert: true },
    }))
  );
}

/** Newer figures onto what is known of a post; a read that gave nothing leaves when it was last read. */
function updated(post: PublishedPost, read: Reading, now: Date): PublishedPost {
  const { figures, gaps } = newer(post, read);
  return { ...post, figures, gaps, read_at: Object.keys(read.figures).length > 0 ? now : post.read_at };
}

const onPost = (doc: SocialCampaignDoc, { post_id, account_id, figures, gaps, read_at }: PublishedPost) => ({
  filter: { _id: doc._id, published: { $elemMatch: { post_id, account_id } } },
  update: { $set: { 'published.$.figures': figures, 'published.$.gaps': gaps, 'published.$.read_at': read_at } },
});

export function byAccount(posts: readonly PublishedPost[]): Map<string, PublishedPost[]> {
  const groups = new Map<string, PublishedPost[]>();
  for (const post of posts) groups.set(post.account_id, [...(groups.get(post.account_id) ?? []), post]);
  return groups;
}

/** How long one read may take before another may start: whatever held it is gone. */
const LOCK_MS = 10 * MINUTE_MS;

/** Take a campaign for reading; null while somebody else is. */
async function claim(campaignId: string, now: Date): Promise<SocialCampaignDoc | null> {
  const free = { campaign_id: campaignId, $or: [{ reading_at: null }, { reading_at: { $lt: new Date(now.getTime() - LOCK_MS) } }] };
  const taken = await note([{ filter: free, update: { $set: { reading_at: now } } }]);
  return taken > 0 ? MarketingSocialCampaignModel.findOne({ campaign_id: campaignId }).lean<SocialCampaignDoc>() : null;
}

async function readAll(doc: SocialCampaignDoc, now: Date): Promise<PublishedPost[]> {
  const read = await inSequence([...byAccount(doc.published)], async ([accountId, posts]) => {
    const readingOf = await readAccountPosts(doc.channel, accountId, posts, now);
    return posts.map((post) => updated(post, readingOf(post), now));
  });
  return read.flat();
}

/** Read every post of a campaign from its network. False when a read of it is already going on. */
export async function readFigures(campaignId: string, now: Date): Promise<boolean> {
  const doc = await claim(campaignId, now);
  if (!doc) return false;
  try {
    const posts = await readAll(doc, now);
    await note(posts.map((post) => onPost(doc, post)));
    await keep(
      posts
        .filter((post) => post.external_id && post.read_at === now)
        .map(({ account_id, external_id, figures, gaps }) => ({ account_id, external_id, platform: doc.channel, campaign_id: campaignId, day: today(now), reading: { figures, gaps }, now }))
    );
    await note([{ filter: { _id: doc._id }, update: { $set: { ...addUp(posts), figures_at: now } } }]);
  } finally {
    await note([{ filter: { _id: doc._id }, update: { $set: { reading_at: null } } }]);
  }
  return true;
}

/** Days a network may still be adding to. */
const SETTLING_DAYS = 3;

/** The last whole days, oldest first, each with where it starts and ends in the admin's zone. */
export function lastDays(now: Date, count = SETTLING_DAYS): InsightDay[] {
  // From the middle of the day, so a day that is an hour short or long is still the right one.
  const noon = startOfAppDay(now).getTime() + DAY_MS / 2;
  const keyOf = (back: number): string => appFormat(new Date(noon - back * DAY_MS), 'yyyy-MM-dd');
  const startOf = (back: number): Date => fromZonedTime(`${keyOf(back)}T00:00:00`, getAppTimeZone());
  return Array.from({ length: count }, (_one, index) => count - index).map((back) => ({ key: keyOf(back), start: startOf(back), end: startOf(back - 1) }));
}

/** Read what an account itself did on the last few days. Networks correct a day for up to three more, so each is read again. */
export async function readAccount(channel: SocialChannel, accountId: string, now: Date): Promise<void> {
  const days = lastDays(now);
  const account = await openAccount(accountId);
  const needs = INSIGHTS[channel].account;
  const readings = typeof account === 'string' ? new Map(days.map((day) => [day.key, allMissing(needs, account)])) : await INSIGHTS[channel].readAccountInsights(account, days);
  await keep([...readings].map(([day, reading]) => ({ account_id: accountId, external_id: '', platform: channel, campaign_id: '', day, reading, now })));
}
