import { logs } from '@observability/log';
import { appFormat } from '@utils/app-time';
import { DAY_MS } from '../campaigns/campaign.types';
import { INSIGHTS } from '../campaigns/social/insights';
import type { Figures, InsightAccount, InsightPost } from '../campaigns/social/insights/insight.types';
import { SocialPostInsightModel } from '../campaigns/social/socialPostInsight.model';
import { SocialPostModel } from './social.model';
import type { FetchedPost, SocialPlatform } from './social.types';

/**
 * Views a network leaves out of its post list. Instagram's media list has no
 * view count, so a synced Reel arrives with `views: null` while its insights
 * API knows the number. Without this the posts table, a post's metrics and the
 * Analytics total all read nothing for Instagram, and the total shows 0.
 *
 * Three ways a post's views reach the synced post, all through recordPostViews:
 *  - a sync reads the insights of the newest posts the list left without views;
 *  - somebody opening a post's insights;
 *  - once per process, the latest snapshot of every post that still has none.
 * A figure nobody gave stays null: it is never written as a zero.
 */

/** Each sync asks about this many posts per account, newest first: each is one or two API calls… */
const RECENT_POSTS = 10;
/** …among those published this recently. */
const WINDOW_MS = 30 * DAY_MS;
const COMPONENT = 'social-accounts';

/** The views a read gave, or null when it gave none. A Reel's plays stand in only when views are missing. */
export const viewsOf = (figures: Figures): number | null => figures.views ?? figures.video_views ?? null;

/** Puts what a read said of a post's views on the synced post. */
export async function recordPostViews(account_id: string, external_id: string, figures: Figures): Promise<void> {
  const views = viewsOf(figures);
  if (views === null || !external_id) return;
  await SocialPostModel.updateOne({ account_id, external_id }, { $set: { views } });
}

const asInsightPost = ({ external_id, published_at }: FetchedPost): InsightPost => ({ external_id, published_at, post_type: 'FEED', media_type: null });

/** The newest posts the list gave no views for, inside the window. */
export function postsWithoutViews(posts: readonly FetchedPost[], now: Date): FetchedPost[] {
  const since = now.getTime() - WINDOW_MS;
  const missing = posts.filter((post) => post.views === null && post.external_id && post.published_at.getTime() >= since);
  missing.sort((a, b) => b.published_at.getTime() - a.published_at.getTime());
  return missing.slice(0, RECENT_POSTS);
}

/**
 * A sync's last step: read the insights of the newest posts that came without
 * views, keep each read as that day's snapshot (the one a post's insights
 * panel reads) and put the views on the post. Never throws: a failed read is
 * logged and the sync it is part of still succeeds.
 */
export async function readRecentViews(accountId: string, platform: SocialPlatform, account: InsightAccount, posts: readonly FetchedPost[], now = new Date()): Promise<void> {
  const asked = postsWithoutViews(posts, now);
  if (asked.length === 0) return;
  try {
    const readings = await INSIGHTS[platform].readPostInsights(account, asked.map(asInsightPost), now);
    const day = appFormat(now, 'yyyy-MM-dd');
    const read = [...readings].filter(([, reading]) => Object.keys(reading.figures).length > 0);
    if (read.length === 0) return;
    await SocialPostInsightModel.bulkWrite(
      read.map(([external_id, { figures, gaps }]) => ({
        updateOne: {
          filter: { account_id: accountId, external_id, day },
          update: { $set: { platform, figures, gaps, read_at: now }, $setOnInsert: { campaign_id: '' } },
          upsert: true,
        },
      }))
    );
    const counted = read.flatMap(([external_id, { figures }]) => {
      const views = viewsOf(figures);
      return views === null ? [] : [{ updateOne: { filter: { account_id: accountId, external_id }, update: { $set: { views } } } }];
    });
    if (counted.length > 0) await SocialPostModel.bulkWrite(counted);
  } catch (error) {
    logs.server.warn(COMPONENT, 'readRecentViews', { error, account_id: accountId, msg: 'reading post views failed' });
  }
}

interface LatestViews {
  _id: { account_id: string; external_id: string };
  views: number;
}

/**
 * Every synced post that still has no views gets them from its latest snapshot
 * that has any. Only a null is filled, so a run changes nothing once it has
 * run, and a figure is never taken away. Returns how many posts it filled.
 */
export async function backfillPostViews(): Promise<number> {
  const latest = await SocialPostInsightModel.aggregate<LatestViews>([
    { $match: { external_id: { $ne: '' }, $or: [{ 'figures.views': { $type: 'number' } }, { 'figures.video_views': { $type: 'number' } }] } },
    { $sort: { day: -1 } },
    {
      $group: {
        _id: { account_id: '$account_id', external_id: '$external_id' },
        views: { $first: { $ifNull: ['$figures.views', '$figures.video_views'] } },
      },
    },
  ]);
  if (latest.length === 0) return 0;
  const result = await SocialPostModel.bulkWrite(
    latest.map(({ _id, views }) => ({
      updateOne: { filter: { account_id: _id.account_id, external_id: _id.external_id, views: null }, update: { $set: { views } } },
    }))
  );
  return result.modifiedCount;
}
