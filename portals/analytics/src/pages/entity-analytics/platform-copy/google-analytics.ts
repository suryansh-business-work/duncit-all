import type { PageCopy } from './types';

/** Analytics > Google Analytics > Insights: one website's traffic. Server keys are prefixed `ga_`. */
export const GOOGLE_ANALYTICS_COPY: PageCopy = {
  kpis: {
    ga_active_now: { title: 'analytics.kpi.gaActiveNow', hint: 'analytics.kpi.gaActiveNowHint' },
    ga_users: { title: 'analytics.kpi.gaUsers', hint: 'analytics.kpi.gaUsersHint' },
    ga_new_users: { title: 'analytics.kpi.gaNewUsers', hint: 'analytics.kpi.gaNewUsersHint' },
    ga_sessions: { title: 'analytics.kpi.gaSessions', hint: 'analytics.kpi.gaSessionsHint' },
    ga_page_views: { title: 'analytics.kpi.gaPageViews', hint: 'analytics.kpi.gaPageViewsHint' },
    ga_pages_per_session: { title: 'analytics.kpi.gaPagesPerSession', hint: 'analytics.kpi.gaPagesPerSessionHint' },
    ga_session_duration: { title: 'analytics.kpi.gaSessionDuration', hint: 'analytics.kpi.gaSessionDurationHint' },
    ga_engagement_rate: { title: 'analytics.kpi.gaEngagementRate', hint: 'analytics.kpi.gaEngagementRateHint' },
    ga_bounce_rate: { title: 'analytics.kpi.gaBounceRate', hint: 'analytics.kpi.gaBounceRateHint' },
    ga_events: { title: 'analytics.kpi.gaEvents', hint: 'analytics.kpi.gaEventsHint' },
    ga_key_events: { title: 'analytics.kpi.gaKeyEvents', hint: 'analytics.kpi.gaKeyEventsHint' },
  },
  trends: {
    ga_audience: { title: 'analytics.trend.gaAudience', hint: 'analytics.trend.gaAudienceHint' },
    ga_traffic: { title: 'analytics.trend.gaTraffic', hint: 'analytics.trend.gaTrafficHint' },
    ga_engagement: { title: 'analytics.trend.gaEngagement', hint: 'analytics.trend.gaEngagementHint' },
    ga_duration: { title: 'analytics.trend.gaDuration', hint: 'analytics.trend.gaDurationHint' },
  },
  series: {},
  breakdowns: {
    ga_channels: 'analytics.breakdown.gaChannels',
    ga_sources: 'analytics.breakdown.gaSources',
    ga_countries: 'analytics.breakdown.gaCountries',
    ga_cities: 'analytics.breakdown.gaCities',
    ga_devices: 'analytics.breakdown.gaDevices',
    ga_browsers: 'analytics.breakdown.gaBrowsers',
    ga_visitors: 'analytics.breakdown.gaVisitors',
  },
  slices: {
    ga_devices: {
      desktop: 'analytics.slice.gaDesktop',
      mobile: 'analytics.slice.gaMobile',
      tablet: 'analytics.slice.gaTablet',
      'smart tv': 'analytics.slice.gaSmartTv',
    },
    ga_visitors: {
      new: 'analytics.slice.gaNewVisitor',
      returning: 'analytics.slice.gaReturningVisitor',
    },
  },
  leaderboards: {
    ga_pages: {
      title: 'analytics.leaderboard.gaPages',
      hint: 'analytics.leaderboard.gaPagesHint',
      name: 'analytics.leaderboard.gaPageName',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    ga_page_col_views: 'analytics.leaderboard.gaPageColViews',
    ga_page_col_users: 'analytics.leaderboard.gaPageColUsers',
    ga_page_col_engagement: 'analytics.leaderboard.gaPageColEngagement',
  },
};
