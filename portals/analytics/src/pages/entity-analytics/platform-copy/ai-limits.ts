import type { PageCopy } from './types';

/** AI usage limits. Apps and AI clients are named by the data; channels, states and statuses are named here. */
export const AI_LIMITS_COPY: PageCopy = {
  kpis: {
    lim_refused: { title: 'analytics.kpi.limRefused', hint: 'analytics.kpi.limRefusedHint' },
    lim_refused_people: { title: 'analytics.kpi.limRefusedPeople', hint: 'analytics.kpi.limRefusedPeopleHint' },
    lim_blocked_now: { title: 'analytics.kpi.limBlockedNow', hint: 'analytics.kpi.limBlockedNowHint' },
    lim_limits_reached: { title: 'analytics.kpi.limLimitsReached', hint: 'analytics.kpi.limLimitsReachedHint' },
    lim_people_near: { title: 'analytics.kpi.limPeopleNear', hint: 'analytics.kpi.limPeopleNearHint' },
    lim_people_reached: { title: 'analytics.kpi.limPeopleReached', hint: 'analytics.kpi.limPeopleReachedHint' },
    lim_people_blocked: { title: 'analytics.kpi.limPeopleBlocked', hint: 'analytics.kpi.limPeopleBlockedHint' },
    lim_requests: { title: 'analytics.kpi.limRequests', hint: 'analytics.kpi.limRequestsHint' },
    lim_requests_pending: { title: 'analytics.kpi.limRequestsPending', hint: 'analytics.kpi.limRequestsPendingHint' },
    lim_approval_rate: { title: 'analytics.kpi.limApprovalRate', hint: 'analytics.kpi.limApprovalRateHint' },
    lim_granted: { title: 'analytics.kpi.limGranted', hint: 'analytics.kpi.limGrantedHint' },
    lim_own_calls: { title: 'analytics.kpi.limOwnCalls', hint: 'analytics.kpi.limOwnCallsHint' },
  },
  trends: {
    lim_refusals: { title: 'analytics.trend.limRefusals', hint: 'analytics.trend.limRefusalsHint' },
    lim_requests: { title: 'analytics.trend.limRequests', hint: 'analytics.trend.limRequestsHint' },
    lim_work: { title: 'analytics.trend.limWork', hint: 'analytics.trend.limWorkHint' },
  },
  series: {
    lim_approved: 'analytics.series.limApproved',
    lim_rejected: 'analytics.series.limRejected',
    lim_duncit_calls: 'analytics.series.limDuncitCalls',
  },
  breakdowns: {
    lim_people_state: 'analytics.breakdown.limPeopleState',
    lim_budget_used: 'analytics.breakdown.limBudgetUsed',
    lim_spend_by_channel: 'analytics.breakdown.limSpendByChannel',
    lim_refused_by_app: 'analytics.breakdown.limRefusedByApp',
    lim_request_status: 'analytics.breakdown.limRequestStatus',
    lim_own_by_client: 'analytics.breakdown.limOwnByClient',
  },
  slices: {
    lim_people_state: {
      OK: 'analytics.slice.limStateOk',
      NEAR: 'analytics.slice.limStateNear',
      REACHED: 'analytics.slice.limStateReached',
      BLOCKED: 'analytics.slice.limStateBlocked',
      UNLIMITED: 'analytics.slice.limStateUnlimited',
    },
    lim_budget_used: {
      MWEB: 'analytics.slice.limMweb',
      NATIVE: 'analytics.slice.limNative',
      PORTAL: 'analytics.slice.limPortal',
      SYSTEM: 'analytics.slice.limSystem',
      OTHER: 'analytics.slice.limOther',
    },
    lim_spend_by_channel: {
      MWEB: 'analytics.slice.limMweb',
      NATIVE: 'analytics.slice.limNative',
      PORTAL: 'analytics.slice.limPortal',
      SYSTEM: 'analytics.slice.limSystem',
      OTHER: 'analytics.slice.limOther',
    },
    lim_request_status: {
      PENDING: 'analytics.slice.limPending',
      APPROVED: 'analytics.slice.limApproved',
      REJECTED: 'analytics.slice.limRejected',
    },
  },
  leaderboards: {
    lim_top_apps: {
      title: 'analytics.leaderboard.limTopApps',
      hint: 'analytics.leaderboard.limTopAppsHint',
      name: 'analytics.leaderboard.limApp',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    lim_app_spend: 'analytics.leaderboard.limAppSpend',
    lim_app_calls: 'analytics.leaderboard.limAppCalls',
    lim_app_refused: 'analytics.leaderboard.limAppRefused',
    lim_app_people: 'analytics.leaderboard.limAppPeople',
    lim_app_limit_used: 'analytics.leaderboard.limAppLimitUsed',
  },
};
