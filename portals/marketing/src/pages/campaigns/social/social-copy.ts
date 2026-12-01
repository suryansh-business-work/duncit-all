import type { T } from '../labels';
import type { SocialMetric } from './queries';

// Every key is written out: the translation gate greps for the literal.

/** What a figure is called. */
export const metricLabel = (t: T, metric: SocialMetric): string =>
  ({
    VIEWS: t('marketing.campaigns.post.views'),
    REACH: t('marketing.campaigns.column.reach'),
    ENGAGEMENT: t('marketing.social.colEngagement'),
    LIKES: t('marketing.social.colLikes'),
    COMMENTS: t('marketing.social.colComments'),
    SHARES: t('marketing.social.colShares'),
    SAVES: t('marketing.campaigns.social.metric.saves'),
    LINK_CLICKS: t('marketing.campaigns.post.linkClicks'),
    POST_CLICKS: t('marketing.campaigns.social.metric.postClicks'),
    PROFILE_VISITS: t('marketing.campaigns.social.metric.profileVisits'),
    FOLLOWS: t('marketing.campaigns.social.metric.follows'),
    VIDEO_VIEWS: t('marketing.campaigns.social.metric.videoViews'),
    WATCH_TIME_S: t('marketing.campaigns.social.metric.watchTime'),
    AVG_WATCH_S: t('marketing.campaigns.social.metric.averageWatch'),
  })[metric];

/** What it counts. */
export const metricHint = (t: T, metric: SocialMetric): string =>
  ({
    VIEWS: t('marketing.campaigns.post.viewsHint'),
    REACH: t('marketing.campaigns.social.metric.reachHint'),
    ENGAGEMENT: t('marketing.campaigns.social.metric.engagementHint'),
    LIKES: t('marketing.campaigns.post.commentsHint'),
    COMMENTS: t('marketing.campaigns.post.commentsHint'),
    SHARES: t('marketing.campaigns.post.commentsHint'),
    SAVES: t('marketing.campaigns.post.commentsHint'),
    LINK_CLICKS: t('marketing.campaigns.social.metric.linkClicksHint'),
    POST_CLICKS: t('marketing.campaigns.social.metric.postClicksHint'),
    PROFILE_VISITS: t('marketing.campaigns.social.metric.profileVisitsHint'),
    FOLLOWS: t('marketing.campaigns.social.metric.followsHint'),
    VIDEO_VIEWS: t('marketing.campaigns.social.metric.videoViewsHint'),
    WATCH_TIME_S: t('marketing.campaigns.social.metric.watchTimeHint'),
    AVG_WATCH_S: t('marketing.campaigns.social.metric.averageWatchHint'),
  })[metric];
