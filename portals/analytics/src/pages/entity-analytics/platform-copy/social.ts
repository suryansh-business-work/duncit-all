import type { PageCopy } from './types';

/**
 * Social Media: the connected accounts, their posts, and the people who write.
 * Accounts are named by the data. A comment the AI has not read is "Not set".
 */
export const SOCIAL_COPY: PageCopy = {
  kpis: {
    soc_connected: { title: 'analytics.kpi.socConnected', hint: 'analytics.kpi.socConnectedHint' },
    soc_attention: { title: 'analytics.kpi.socAttention', hint: 'analytics.kpi.socAttentionHint' },
    soc_followers: { title: 'analytics.kpi.socFollowers', hint: 'analytics.kpi.socFollowersHint' },
    soc_follower_growth: { title: 'analytics.kpi.socFollowerGrowth', hint: 'analytics.kpi.socFollowerGrowthHint' },
    soc_published: { title: 'analytics.kpi.socPublished', hint: 'analytics.kpi.socPublishedHint' },
    soc_engagement: { title: 'analytics.kpi.socEngagement', hint: 'analytics.kpi.socEngagementHint' },
    soc_deleted_posts: { title: 'analytics.kpi.socDeletedPosts', hint: 'analytics.kpi.socDeletedPostsHint' },
    soc_messages: { title: 'analytics.kpi.socMessages', hint: 'analytics.kpi.socMessagesHint' },
    soc_reply_time: { title: 'analytics.kpi.socReplyTime', hint: 'analytics.kpi.socReplyTimeHint' },
    soc_unread_chats: { title: 'analytics.kpi.socUnreadChats', hint: 'analytics.kpi.socUnreadChatsHint' },
    soc_comments: { title: 'analytics.kpi.socComments', hint: 'analytics.kpi.socCommentsHint' },
    soc_auto_replies: { title: 'analytics.kpi.socAutoReplies', hint: 'analytics.kpi.socAutoRepliesHint' },
  },
  trends: {
    soc_audience: { title: 'analytics.trend.socAudience', hint: 'analytics.trend.socAudienceHint' },
    soc_reactions: { title: 'analytics.trend.socReactions', hint: 'analytics.trend.socReactionsHint' },
    soc_inbox: { title: 'analytics.trend.socInbox', hint: 'analytics.trend.socInboxHint' },
  },
  series: {
    soc_views: 'analytics.series.socViews',
    soc_replies: 'analytics.series.socReplies',
  },
  breakdowns: {
    soc_accounts_by_network: 'analytics.breakdown.socAccountsByNetwork',
    soc_posts_by_status: 'analytics.breakdown.socPostsByStatus',
    soc_post_insights: 'analytics.breakdown.socPostInsights',
    soc_comment_status: 'analytics.breakdown.socCommentStatus',
    soc_comment_feeling: 'analytics.breakdown.socCommentFeeling',
    soc_post_quality: 'analytics.breakdown.socPostQuality',
  },
  slices: {
    soc_accounts_by_network: {
      INSTAGRAM: 'analytics.slice.socInstagram',
      FACEBOOK: 'analytics.slice.socFacebook',
      THREADS: 'analytics.slice.socThreads',
      YOUTUBE: 'analytics.slice.socYoutube',
      LINKEDIN: 'analytics.slice.socLinkedin',
      X: 'analytics.slice.socX',
    },
    soc_posts_by_status: {
      DRAFT: 'analytics.slice.socDraft',
      PENDING_APPROVAL: 'analytics.slice.socPendingApproval',
      SCHEDULED: 'analytics.slice.socScheduled',
      PUBLISHING: 'analytics.slice.socPublishing',
      PUBLISHED: 'analytics.slice.socPublished',
      PARTIAL: 'analytics.slice.socPartial',
      FAILED: 'analytics.slice.socFailed',
    },
    soc_post_insights: {
      views: 'analytics.slice.socViews',
      reach: 'analytics.slice.socReach',
      engagement: 'analytics.slice.socEngagement',
      likes: 'analytics.slice.socLikes',
      comments: 'analytics.slice.socComments',
      shares: 'analytics.slice.socShares',
      saves: 'analytics.slice.socSaves',
      link_clicks: 'analytics.slice.socLinkClicks',
      post_clicks: 'analytics.slice.socPostClicks',
      profile_visits: 'analytics.slice.socProfileVisits',
      follows: 'analytics.slice.socFollows',
      video_views: 'analytics.slice.socVideoViews',
    },
    soc_comment_status: {
      OPEN: 'analytics.slice.socOpen',
      REPLIED: 'analytics.slice.socReplied',
      DONE: 'analytics.slice.socDone',
      SPAM: 'analytics.slice.socSpam',
    },
    soc_comment_feeling: {
      POSITIVE: 'analytics.slice.socPositive',
      NEUTRAL: 'analytics.slice.socNeutral',
      NEGATIVE: 'analytics.slice.socNegative',
    },
    soc_post_quality: {
      quality_0: 'analytics.slice.socQualityUnder40',
      quality_40: 'analytics.slice.socQuality40To59',
      quality_60: 'analytics.slice.socQuality60To79',
      quality_80: 'analytics.slice.socQuality80Plus',
    },
  },
  leaderboards: {
    soc_top_accounts: {
      title: 'analytics.leaderboard.socTopAccounts',
      hint: 'analytics.leaderboard.socTopAccountsHint',
      name: 'analytics.leaderboard.socAccount',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    soc_engagement: 'analytics.leaderboard.socEngagement',
    soc_posts: 'analytics.leaderboard.socPosts',
    soc_views: 'analytics.leaderboard.socViews',
    soc_followers: 'analytics.leaderboard.socFollowers',
    soc_growth: 'analytics.leaderboard.socGrowth',
  },
};
