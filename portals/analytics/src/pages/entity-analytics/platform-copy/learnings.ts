import type { PageCopy } from './types';

/**
 * Growth > Learnings. Videos and topics are named by the data; languages, how a
 * view ended and the answers to "was this helpful" are named here.
 */
export const LEARNINGS_COPY: PageCopy = {
  kpis: {
    lrn_views: { title: 'analytics.kpi.lrnViews', hint: 'analytics.kpi.lrnViewsHint' },
    lrn_viewers: { title: 'analytics.kpi.lrnViewers', hint: 'analytics.kpi.lrnViewersHint' },
    lrn_plays: { title: 'analytics.kpi.lrnPlays', hint: 'analytics.kpi.lrnPlaysHint' },
    lrn_completion_rate: { title: 'analytics.kpi.lrnCompletionRate', hint: 'analytics.kpi.lrnCompletionRateHint' },
    lrn_likes: { title: 'analytics.kpi.lrnLikes', hint: 'analytics.kpi.lrnLikesHint' },
    lrn_saves: { title: 'analytics.kpi.lrnSaves', hint: 'analytics.kpi.lrnSavesHint' },
    lrn_comments: { title: 'analytics.kpi.lrnComments', hint: 'analytics.kpi.lrnCommentsHint' },
    lrn_shares: { title: 'analytics.kpi.lrnShares', hint: 'analytics.kpi.lrnSharesHint' },
    lrn_downloads: { title: 'analytics.kpi.lrnDownloads', hint: 'analytics.kpi.lrnDownloadsHint' },
    lrn_helpful_rate: { title: 'analytics.kpi.lrnHelpfulRate', hint: 'analytics.kpi.lrnHelpfulRateHint' },
    lrn_link_clicks: { title: 'analytics.kpi.lrnLinkClicks', hint: 'analytics.kpi.lrnLinkClicksHint' },
    lrn_published: { title: 'analytics.kpi.lrnPublished', hint: 'analytics.kpi.lrnPublishedHint' },
  },
  trends: {
    lrn_watching: { title: 'analytics.trend.lrnWatching', hint: 'analytics.trend.lrnWatchingHint' },
    lrn_engagement: { title: 'analytics.trend.lrnEngagement', hint: 'analytics.trend.lrnEngagementHint' },
    lrn_reach: { title: 'analytics.trend.lrnReach', hint: 'analytics.trend.lrnReachHint' },
  },
  series: {
    lrn_completed: 'analytics.series.lrnCompleted',
  },
  breakdowns: {
    lrn_views_by_topic: 'analytics.breakdown.lrnViewsByTopic',
    lrn_views_by_language: 'analytics.breakdown.lrnViewsByLanguage',
    lrn_completion: 'analytics.breakdown.lrnCompletion',
    lrn_ratings: 'analytics.breakdown.lrnRatings',
    lrn_videos_by_topic: 'analytics.breakdown.lrnVideosByTopic',
  },
  slices: {
    lrn_views_by_language: {
      en: 'analytics.slice.lrnEnglish',
      hi: 'analytics.slice.lrnHindi',
    },
    lrn_completion: {
      COMPLETED: 'analytics.slice.lrnPlayedThrough',
      NOT_COMPLETED: 'analytics.slice.lrnMarkedWatched',
    },
    lrn_ratings: {
      HELPFUL: 'analytics.slice.lrnHelpful',
      NOT_HELPFUL: 'analytics.slice.lrnNotHelpful',
    },
  },
  leaderboards: {
    lrn_top_videos: {
      title: 'analytics.leaderboard.lrnTopVideos',
      hint: 'analytics.leaderboard.lrnTopVideosHint',
      name: 'analytics.leaderboard.lrnVideo',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    lrn_views: 'analytics.leaderboard.lrnViews',
    lrn_plays: 'analytics.leaderboard.lrnPlays',
    lrn_likes: 'analytics.leaderboard.lrnLikes',
    lrn_saves: 'analytics.leaderboard.lrnSaves',
    lrn_shares: 'analytics.leaderboard.lrnShares',
    lrn_helpful_rate: 'analytics.leaderboard.lrnHelpfulRate',
  },
};
