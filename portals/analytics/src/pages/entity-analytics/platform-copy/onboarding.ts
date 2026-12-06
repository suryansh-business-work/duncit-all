import type { PageCopy } from './types';

/** Onboarding: how people become partners. Categories are named by the data. */
export const ONBOARDING_COPY: PageCopy = {
  kpis: {
    onb_surveys_filled: { title: 'analytics.kpi.onbSurveysFilled', hint: 'analytics.kpi.onbSurveysFilledHint' },
    onb_meeting_requests: { title: 'analytics.kpi.onbMeetingRequests', hint: 'analytics.kpi.onbMeetingRequestsHint' },
    onb_waiting: { title: 'analytics.kpi.onbWaiting', hint: 'analytics.kpi.onbWaitingHint' },
    onb_upcoming: { title: 'analytics.kpi.onbUpcoming', hint: 'analytics.kpi.onbUpcomingHint' },
    onb_meetings_held: { title: 'analytics.kpi.onbMeetingsHeld', hint: 'analytics.kpi.onbMeetingsHeldHint' },
    onb_wait_days: { title: 'analytics.kpi.onbWaitDays', hint: 'analytics.kpi.onbWaitDaysHint' },
    onb_undecided: { title: 'analytics.kpi.onbUndecided', hint: 'analytics.kpi.onbUndecidedHint' },
    onb_approved: { title: 'analytics.kpi.onbApproved', hint: 'analytics.kpi.onbApprovedHint' },
    onb_approval_rate: { title: 'analytics.kpi.onbApprovalRate', hint: 'analytics.kpi.onbApprovalRateHint' },
    onb_host_requests: { title: 'analytics.kpi.onbHostRequests', hint: 'analytics.kpi.onbHostRequestsHint' },
    onb_host_requests_open: {
      title: 'analytics.kpi.onbHostRequestsOpen',
      hint: 'analytics.kpi.onbHostRequestsOpenHint',
    },
    onb_approvals_pending: {
      title: 'analytics.kpi.onbApprovalsPending',
      hint: 'analytics.kpi.onbApprovalsPendingHint',
    },
  },
  trends: {
    onb_meetings: { title: 'analytics.trend.onbMeetings', hint: 'analytics.trend.onbMeetingsHint' },
    onb_decisions: { title: 'analytics.trend.onbDecisions', hint: 'analytics.trend.onbDecisionsHint' },
    onb_inflow: { title: 'analytics.trend.onbInflow', hint: 'analytics.trend.onbInflowHint' },
  },
  series: {
    onb_moved: 'analytics.series.onbMoved',
    onb_denied: 'analytics.series.onbDenied',
    onb_approvals_raised: 'analytics.series.onbApprovalsRaised',
  },
  breakdowns: {
    onb_meeting_status: 'analytics.breakdown.onbMeetingStatus',
    onb_meeting_kind: 'analytics.breakdown.onbMeetingKind',
    onb_approval_status: 'analytics.breakdown.onbApprovalStatus',
    onb_survey_source: 'analytics.breakdown.onbSurveySource',
    onb_host_request_status: 'analytics.breakdown.onbHostRequestStatus',
    onb_approvals_by_type: 'analytics.breakdown.onbApprovalsByType',
  },
  slices: {
    onb_meeting_status: {
      REQUESTED: 'analytics.slice.onbRequested',
      SCHEDULED: 'analytics.slice.onbScheduled',
      DONE: 'analytics.slice.onbDone',
      REJECTED: 'analytics.slice.onbRejectedByStaff',
      CANCELLED: 'analytics.slice.onbCancelled',
    },
    onb_meeting_kind: {
      VENUE: 'analytics.slice.onbVenue',
      HOST: 'analytics.slice.onbHost',
      ECOMM: 'analytics.slice.onbEcomm',
      CLUB_ADMIN: 'analytics.slice.onbClubAdmin',
      FREELANCER: 'analytics.slice.onbFreelancer',
    },
    onb_approval_status: {
      NONE: 'analytics.slice.onbNotDecided',
      PENDING: 'analytics.slice.onbFeedbackSent',
      APPROVED: 'analytics.slice.onbApproved',
      DENIED: 'analytics.slice.onbDenied',
    },
    onb_survey_source: {
      MANUAL: 'analytics.slice.onbSurveyManual',
      LINK: 'analytics.slice.onbSurveyLink',
      APP: 'analytics.slice.onbSurveyApp',
    },
    onb_host_request_status: {
      REQUESTED: 'analytics.slice.onbHostRequested',
      ACKNOWLEDGED: 'analytics.slice.onbHostAcknowledged',
      APPROVED: 'analytics.slice.onbHostApproved',
      REJECTED: 'analytics.slice.onbHostRejected',
    },
    onb_approvals_by_type: {
      ECOMM_BRAND_CHANGE: 'analytics.slice.onbBrandChange',
      ECOMM_PRODUCT_CHANGE: 'analytics.slice.onbProductChange',
      WAREHOUSE_APPROVAL: 'analytics.slice.onbWarehouse',
      PORTAL_ACCESS: 'analytics.slice.onbPortalAccess',
    },
  },
  leaderboards: {
    onb_categories: {
      title: 'analytics.leaderboard.onbCategories',
      hint: 'analytics.leaderboard.onbCategoriesHint',
      name: 'analytics.leaderboard.onbCategory',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    onb_category_meetings: 'analytics.leaderboard.onbCategoryMeetings',
    onb_category_held: 'analytics.leaderboard.onbCategoryHeld',
    onb_category_approved: 'analytics.leaderboard.onbCategoryApproved',
    onb_category_host_requests: 'analytics.leaderboard.onbCategoryHostRequests',
  },
};
