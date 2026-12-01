import { addDays, min } from 'date-fns';
import type { Types } from 'mongoose';
import { SocialAccountModel, SocialAccountSnapshotModel, SocialPostModel } from '@modules/crm/marketing/social/social.model';
import { SocialScheduledPostModel } from '@modules/crm/marketing/social/social.publish.model';
import { SocialPostQualityModel } from '@modules/crm/marketing/social/social.quality.model';
import { followerSeries } from '@modules/crm/marketing/social/social.analytics';
import type { SocialAccountStatus, SocialPlatform, SocialPublishStatus } from '@modules/crm/marketing/social/social.types';
import { MarketingSocialCampaignModel } from '@modules/crm/marketing/campaigns/social/socialCampaign.model';
import { SocialPostInsightModel } from '@modules/crm/marketing/campaigns/social/socialPostInsight.model';
import type { SocialMetric } from '@modules/crm/marketing/campaigns/social/insights/insight.types';
import { bucketOfDay, dayKeyIn, inEitherPeriod, inRange, seriesFromDays, type AnalyticsWindow } from './window';
import { perDay, tallyOf, type CountRow, type PeriodDayKey, type Tally } from './aggregates';
import { countMap } from './shapes';

/**
 * What the Social Media analytics page reads of accounts and posts. The posts,
 * followers and figures are the synced rows Marketing › Analytics › Social
 * reads, for the accounts connected now.
 */

export interface SocialAccountRow {
  id: string;
  name: string;
  platform: SocialPlatform;
  status: SocialAccountStatus;
  followers: number;
  /** The daily check failed, though the account still counts as connected. */
  unhealthy: boolean;
}

interface AccountDoc {
  _id: Types.ObjectId;
  name: string;
  handle: string;
  platform: SocialPlatform;
  status: SocialAccountStatus;
  followers: number;
  health_ok: boolean | null;
}

export async function loadSocialAccounts(): Promise<SocialAccountRow[]> {
  const docs = await SocialAccountModel.find()
    .select('name handle platform status followers health_ok')
    .lean<AccountDoc[]>();
  return docs.map((doc) => ({
    id: doc._id.toHexString(),
    name: doc.name || doc.handle,
    platform: doc.platform,
    status: doc.status,
    followers: doc.followers,
    unhealthy: doc.health_ok === false,
  }));
}

/** A post written in Duncit counts once it is out, even to only some of its networks. */
const OUT: readonly SocialPublishStatus[] = ['PUBLISHED', 'PARTIAL'];

export const publishedDays = (window: AnalyticsWindow) =>
  SocialScheduledPostModel.aggregate<CountRow>([{ $match: { status: { $in: OUT } } }, ...perDay('published_at', window)]);

/** Every post written in Duncit, by where it stands now. */
export const postsByStatus = async () =>
  countMap(await SocialScheduledPostModel.aggregate<Tally>([tallyOf('$status')]));

/** Posts of social campaigns, on the day they were noticed to be gone from their network. */
export const deletedPostDays = (window: AnalyticsWindow) =>
  MarketingSocialCampaignModel.aggregate<CountRow>([
    { $match: inEitherPeriod('published.gone_at', window) },
    { $unwind: '$published' },
    ...perDay('published.gone_at', window),
  ]);

export interface ReactionDay {
  _id: PeriodDayKey;
  engagement: number;
  views: number;
}

/** What the networks reported, on the day each post went out. A network that reports no views adds none. */
export const reactionDays = (window: AnalyticsWindow, ids: readonly string[]) =>
  SocialPostModel.aggregate<ReactionDay>([
    { $match: { account_id: { $in: ids } } },
    ...perDay('published_at', window, { engagement: { $sum: '$engagement' }, views: { $sum: '$views' } }),
  ]);

export interface AccountFigures {
  _id: string;
  posts: number;
  engagement: number;
  views: number;
  /** Posts whose views the network reported; with none, the views are unknown. */
  with_views: number;
}

export async function accountFigures(from: Date, to: Date, ids: readonly string[]): Promise<Map<string, AccountFigures>> {
  const rows = await SocialPostModel.aggregate<AccountFigures>([
    { $match: { account_id: { $in: ids }, published_at: inRange(from, to) } },
    {
      $group: {
        _id: '$account_id',
        posts: { $sum: 1 },
        engagement: { $sum: '$engagement' },
        views: { $sum: '$views' },
        with_views: { $sum: { $cond: [{ $isNumber: '$views' }, 1, 0] } },
      },
    },
  ]);
  return new Map(rows.map((row) => [row._id, row]));
}

interface Reading {
  day: string;
  followers: number;
}

/** One account's follower counts at the edges of both periods; null where nothing was read by then. */
export interface FollowerEdges {
  _id: string;
  first: Reading;
  prev_open: Reading | null;
  prev_close: Reading | null;
  open: Reading | null;
  close: Reading;
}

const READING = { day: '$day', followers: '$followers' };
/** The last reading taken on or before `day`. Readings compare by their day first. */
const readBy = (day: string) => ({ $max: { $cond: [{ $lte: ['$day', day] }, READING, null] } });

export function loadFollowerEdges(window: AnalyticsWindow, ids: readonly string[]) {
  const day = (date: Date) => dayKeyIn(date, window.zone);
  return SocialAccountSnapshotModel.aggregate<FollowerEdges>([
    { $match: { account_id: { $in: ids }, day: { $lte: day(window.to) } } },
    {
      $group: {
        _id: '$account_id',
        first: { $min: READING },
        prev_open: readBy(day(window.prevFrom)),
        prev_close: readBy(day(window.prevTo)),
        open: readBy(day(window.from)),
        close: { $max: READING },
      },
    },
  ]);
}

/** Every calendar day of the window, oldest first. */
function daysOf({ from, to, days, zone }: AnalyticsWindow): string[] {
  const keys = Array.from({ length: days + 1 }, (_one, index) => dayKeyIn(min([addDays(from, index), to]), zone));
  return [...new Set([...keys, dayKeyIn(to, zone)])];
}

/** How many followed the accounts by the end of each bucket: a level, so each bucket is its last day's. */
export async function followerLevels(window: AnalyticsWindow, ids: readonly string[]): Promise<number[]> {
  const days = daysOf(window);
  const totals = await followerSeries(days, [...ids]);
  const last = new Map<string, number>();
  for (const [index, day] of days.entries()) last.set(bucketOfDay(day, window.granularity), totals[index] ?? 0);
  return seriesFromDays(
    [...last].map(([_id, value]) => ({ _id, value })),
    window
  );
}

/** The figures a network counts; the two watch times are seconds. */
const COUNTED: readonly SocialMetric[] = [
  'views',
  'reach',
  'engagement',
  'likes',
  'comments',
  'shares',
  'saves',
  'link_clicks',
  'post_clicks',
  'profile_visits',
  'follows',
  'video_views',
];

/**
 * What the networks' insights said of the posts read in the period. A reading
 * is a running total, so each post counts by its latest one, and a figure no
 * network gave is not here at all.
 */
export async function loadPostInsights(window: AnalyticsWindow, ids: readonly string[]): Promise<Map<string, number>> {
  const day = { $gte: dayKeyIn(window.from, window.zone), $lte: dayKeyIn(window.to, window.zone) };
  const rows = await SocialPostInsightModel.aggregate<Tally>([
    { $match: { account_id: { $in: ids }, external_id: { $gt: '' }, day } },
    {
      $group: {
        _id: { account: '$account_id', post: '$external_id' },
        latest: { $max: { day: '$day', figures: '$figures' } },
      },
    },
    { $project: { metric: { $objectToArray: '$latest.figures' } } },
    { $unwind: '$metric' },
    { $match: { 'metric.k': { $in: COUNTED } } },
    { $group: { _id: '$metric.k', count: { $sum: '$metric.v' } } },
  ]);
  return countMap(rows);
}

/** The scores of the posts whose quality was last checked in the period. */
export async function loadQualityScores(from: Date, to: Date): Promise<number[]> {
  const checks = await SocialPostQualityModel.find({ checked_at: inRange(from, to) })
    .select('score')
    .lean<Array<{ score: number }>>();
  return checks.map((check) => check.score);
}
