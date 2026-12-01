import type { PageCopy } from './types';

/** Growth > Ads: ad requests, Marketing's decisions and what is showing. */
export const ADS_COPY: PageCopy = {
  kpis: {
    ads_submitted: { title: 'analytics.kpi.adsSubmitted', hint: 'analytics.kpi.adsSubmittedHint' },
    ads_approved: { title: 'analytics.kpi.adsApproved', hint: 'analytics.kpi.adsApprovedHint' },
    ads_rejected: { title: 'analytics.kpi.adsRejected', hint: 'analytics.kpi.adsRejectedHint' },
    ads_approval_rate: { title: 'analytics.kpi.adsApprovalRate', hint: 'analytics.kpi.adsApprovalRateHint' },
    ads_review_days: { title: 'analytics.kpi.adsReviewDays', hint: 'analytics.kpi.adsReviewDaysHint' },
    ads_estimated: { title: 'analytics.kpi.adsEstimated', hint: 'analytics.kpi.adsEstimatedHint' },
    ads_approved_cost: { title: 'analytics.kpi.adsApprovedCost', hint: 'analytics.kpi.adsApprovedCostHint' },
    ads_pending: { title: 'analytics.kpi.adsPending', hint: 'analytics.kpi.adsPendingHint' },
    ads_overdue: { title: 'analytics.kpi.adsOverdue', hint: 'analytics.kpi.adsOverdueHint' },
    ads_live: { title: 'analytics.kpi.adsLive', hint: 'analytics.kpi.adsLiveHint' },
    ads_live_value: { title: 'analytics.kpi.adsLiveValue', hint: 'analytics.kpi.adsLiveValueHint' },
    ads_scheduled: { title: 'analytics.kpi.adsScheduled', hint: 'analytics.kpi.adsScheduledHint' },
  },
  trends: {
    ads_requests: { title: 'analytics.trend.adsRequests', hint: 'analytics.trend.adsRequestsHint' },
    ads_worth: { title: 'analytics.trend.adsWorth', hint: 'analytics.trend.adsWorthHint' },
  },
  series: {},
  breakdowns: {
    ads_by_status: 'analytics.breakdown.adsByStatus',
    ads_by_position: 'analytics.breakdown.adsByPosition',
    ads_worth_by_position: 'analytics.breakdown.adsWorthByPosition',
    ads_by_kind: 'analytics.breakdown.adsByKind',
    ads_by_media: 'analytics.breakdown.adsByMedia',
  },
  slices: {
    ads_by_status: {
      PENDING: 'analytics.slice.adsPending',
      APPROVED: 'analytics.slice.adsApproved',
      LIVE: 'analytics.slice.adsLive',
      EXPIRED: 'analytics.slice.adsExpired',
      REJECTED: 'analytics.slice.adsRejected',
    },
    ads_by_position: {
      AUTO: 'analytics.slice.adsAuto',
      HOME_BOTTOM: 'analytics.slice.adsHomeBottom',
      SIDEBAR: 'analytics.slice.adsSidebar',
      EXPLORE_SCROLL: 'analytics.slice.adsExploreScroll',
      STATUS: 'analytics.slice.adsStories',
      VENUE_LIST: 'analytics.slice.adsVenueList',
      CLUB_LIST: 'analytics.slice.adsClubList',
      POD_LIST: 'analytics.slice.adsPodList',
      POD_DETAILS: 'analytics.slice.adsPodDetails',
    },
    ads_worth_by_position: {
      AUTO: 'analytics.slice.adsWorthAuto',
      HOME_BOTTOM: 'analytics.slice.adsWorthHomeBottom',
      SIDEBAR: 'analytics.slice.adsWorthSidebar',
      EXPLORE_SCROLL: 'analytics.slice.adsWorthExploreScroll',
      STATUS: 'analytics.slice.adsWorthStories',
      VENUE_LIST: 'analytics.slice.adsWorthVenueList',
      CLUB_LIST: 'analytics.slice.adsWorthClubList',
      POD_LIST: 'analytics.slice.adsWorthPodList',
      POD_DETAILS: 'analytics.slice.adsWorthPodDetails',
    },
    ads_by_kind: {
      PLACEMENT: 'analytics.slice.adsPlacement',
      PRODUCT_AD: 'analytics.slice.adsProductAd',
      BRAND_AD: 'analytics.slice.adsBrandAd',
    },
    ads_by_media: {
      IMAGE: 'analytics.slice.adsImage',
      VIDEO: 'analytics.slice.adsVideo',
    },
  },
  leaderboards: {
    ads_top_advertisers: {
      title: 'analytics.leaderboard.adsTopAdvertisers',
      hint: 'analytics.leaderboard.adsTopAdvertisersHint',
      name: 'analytics.leaderboard.adsAdvertiser',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    ads_submitted: 'analytics.leaderboard.adsSubmitted',
    ads_approved: 'analytics.leaderboard.adsApproved',
    ads_rejected: 'analytics.leaderboard.adsRejected',
    ads_estimated: 'analytics.leaderboard.adsEstimated',
    ads_approved_cost: 'analytics.leaderboard.adsApprovedCost',
  },
};
