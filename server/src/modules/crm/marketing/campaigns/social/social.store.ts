import type { PipelineStage } from 'mongoose';
import { socialPublishService } from '../../social/social.publish.service';
import { DAY_MS, SOCIAL_CHANNELS, type CampaignChannel } from '../campaign.types';
import type { CampaignDetailParts, CampaignStore } from '../campaignStore';
import { clickStory, type ClickStory } from './social.clicks';
import { trendOf } from './social.report';
import { cancelSocialCampaign, launchSocialCampaign, removeSocialCampaign, retrySocialCampaign, socialCampaignById } from './social.service';
import { socialActions } from './social.state';
import { MarketingSocialCampaignModel, type SocialCampaignDoc } from './socialCampaign.model';

/** Campaigns of posts, read and acted on as campaigns. */

const none = { $literal: 0 };
/** People it reached where the network counts them, else how often it was seen. */
const SEEN = { $ifNull: ['$figures.reach', { $ifNull: ['$figures.views', 0] }] };

/** Its posts that the network no longer has, once for each account. */
const GONE = { $size: { $filter: { input: '$published', as: 'post', cond: { $ne: [{ $ifNull: ['$$post.gone_at', null] }, null] } } } };

/**
 * A campaign of posts as a row:
 *  - total, reachable   whoever followed its accounts when it was launched
 *  - sent, delivered    its posts that are out, once for each account
 *  - opened             people it reached, or its views where the network gives no reach
 *  - opens              its views
 *  - clicked, clicks    people who followed its links, and how often they did
 *  - replied            comments on its posts
 *  - failed             its posts that were refused, once for each account
 *  - conversions        sign-ups, bookings and other payments its links led to
 */
const stages = (channel: CampaignChannel): PipelineStage[] => [
  { $match: { channel } },
  {
    $project: {
      campaign_id: 1,
      channel: 1,
      name: 1,
      description: 1,
      state: '$status',
      audience_kind: { $literal: 'FOLLOWERS' },
      audience_list_id: { $literal: null },
      audience_name: 1,
      audience_list_kind: { $literal: null },
      audience_mode: { $literal: null },
      scheduled_at: 1,
      started_at: 1,
      sent_at: 1,
      ends_at: { $literal: null },
      created_at: 1,
      updated_at: 1,
      created_by: 1,
      error: 1,
      hold_until: 1,
      hold_reason: 1,
      total: { $sum: '$accounts.followers' },
      reachable: { $sum: '$accounts.followers' },
      sent: '$sent_count',
      delivered: '$sent_count',
      opened: SEEN,
      clicked: '$unique_click_count',
      replied: { $ifNull: ['$figures.comments', 0] },
      dismissed: none,
      unsubscribed: none,
      skipped: none,
      failed: '$failed_count',
      deleted_posts: GONE,
      opens: { $ifNull: ['$figures.views', 0] },
      clicks: '$click_count',
      machine_opens: none,
      conversions: 1,
      revenue: 1,
      cost: none,
    },
  },
];

/** The hours of a young campaign are told one by one; after a few days, its days. */
const HOURLY_FOR_MS = 4 * DAY_MS;

const unitOf = (doc: SocialCampaignDoc): 'hour' | 'day' => (doc.started_at && Date.now() - doc.started_at.getTime() > HOURLY_FOR_MS ? 'day' : 'hour');

/** A post has no opens to tell its days by: they are the views it gained, beside the clicks on its links. */
async function timelineOf(doc: SocialCampaignDoc, story: ClickStory, unit: 'hour' | 'day') {
  if (unit === 'hour') return story.timeline;
  const trend = await trendOf(doc);
  return trend.map((point) => ({ at: point.day, opened: Math.max(0, point.views ?? 0), clicked: point.clicks, delivered: 0 }));
}

async function detail(campaignId: string): Promise<CampaignDetailParts> {
  const doc = await socialCampaignById(campaignId);
  const unit = unitOf(doc);
  const [posts, story] = await Promise.all([socialPublishService.ofCampaign(campaignId), clickStory(doc.links.map((link) => link.short_link_id), unit)]);
  return {
    audience: null,
    skips: [],
    links: doc.links.map(({ url, clicks, people, last_at }, index) => ({ index, url, kind: 'TEXT', clicks, people, last_at })),
    content: {
      timeline_unit: unit.toUpperCase(),
      timeline: await timelineOf(doc, story, unit),
      heatmap: story.heatmap,
      where: story.where,
      social: {
        goal: doc.goal,
        account_ids: doc.account_ids,
        needs_approval: doc.needs_approval,
        plan: doc.plan.map(({ post_id, at }) => ({ post_id, scheduled_at: at?.toISOString() ?? null })),
        posts,
        insights_at: doc.figures_at?.toISOString() ?? null,
      },
    },
  };
}

export const socialStore: CampaignStore = {
  channels: SOCIAL_CHANNELS,
  model: MarketingSocialCampaignModel as never,
  stages,
  detail,
  recipients: null,
  // Whoever follows its accounts: there is no list behind it.
  listIds: () => Promise.resolve([]),
  actions: socialActions,
  launch: launchSocialCampaign,
  cancel: cancelSocialCampaign,
  retry: retrySocialCampaign,
  remove: removeSocialCampaign,
};
