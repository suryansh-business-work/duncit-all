import type { PageCopy } from './types';

/**
 * Company > Staff Targets: monthly employee targets and what was reported
 * against them. Months and goal units are named by the data.
 */
export const STAFF_TARGETS_COPY: PageCopy = {
  kpis: {
    tgt_set: { title: 'analytics.kpi.tgtSet', hint: 'analytics.kpi.tgtSetHint' },
    tgt_reported: { title: 'analytics.kpi.tgtReported', hint: 'analytics.kpi.tgtReportedHint' },
    tgt_met: { title: 'analytics.kpi.tgtMet', hint: 'analytics.kpi.tgtMetHint' },
    tgt_met_rate: { title: 'analytics.kpi.tgtMetRate', hint: 'analytics.kpi.tgtMetRateHint' },
    tgt_avg_completion: { title: 'analytics.kpi.tgtAvgCompletion', hint: 'analytics.kpi.tgtAvgCompletionHint' },
    tgt_missed: { title: 'analytics.kpi.tgtMissed', hint: 'analytics.kpi.tgtMissedHint' },
    tgt_report_rate: { title: 'analytics.kpi.tgtReportRate', hint: 'analytics.kpi.tgtReportRateHint' },
    tgt_reviewed: { title: 'analytics.kpi.tgtReviewed', hint: 'analytics.kpi.tgtReviewedHint' },
    tgt_review_days: { title: 'analytics.kpi.tgtReviewDays', hint: 'analytics.kpi.tgtReviewDaysHint' },
    tgt_month_total: { title: 'analytics.kpi.tgtMonthTotal', hint: 'analytics.kpi.tgtMonthTotalHint' },
    tgt_waiting_review: { title: 'analytics.kpi.tgtWaitingReview', hint: 'analytics.kpi.tgtWaitingReviewHint' },
    tgt_reminders_due: { title: 'analytics.kpi.tgtRemindersDue', hint: 'analytics.kpi.tgtRemindersDueHint' },
  },
  trends: {
    tgt_activity: { title: 'analytics.trend.tgtActivity', hint: 'analytics.trend.tgtActivityHint' },
    tgt_results: { title: 'analytics.trend.tgtResults', hint: 'analytics.trend.tgtResultsHint' },
    tgt_completion: { title: 'analytics.trend.tgtCompletion', hint: 'analytics.trend.tgtCompletionHint' },
  },
  series: {
    tgt_below: 'analytics.series.tgtBelow',
  },
  breakdowns: {
    tgt_by_status: 'analytics.breakdown.tgtByStatus',
    tgt_by_completion: 'analytics.breakdown.tgtByCompletion',
    tgt_by_month: 'analytics.breakdown.tgtByMonth',
    tgt_goals_by_unit: 'analytics.breakdown.tgtGoalsByUnit',
  },
  slices: {
    tgt_by_status: {
      ASSIGNED: 'analytics.slice.tgtAssigned',
      SUBMITTED: 'analytics.slice.tgtSubmitted',
      REVIEWED: 'analytics.slice.tgtReviewed',
    },
    tgt_by_completion: {
      p0: 'analytics.slice.tgtNone',
      p1: 'analytics.slice.tgtUnderHalf',
      p50: 'analytics.slice.tgtHalf',
      p80: 'analytics.slice.tgtNearly',
      p100: 'analytics.slice.tgtFull',
    },
  },
  leaderboards: {
    tgt_top_departments: {
      title: 'analytics.leaderboard.tgtTopDepartments',
      hint: 'analytics.leaderboard.tgtTopDepartmentsHint',
      name: 'analytics.leaderboard.tgtDepartment',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    tgt_reported: 'analytics.leaderboard.tgtReported',
    tgt_met: 'analytics.leaderboard.tgtMet',
    tgt_met_rate: 'analytics.leaderboard.tgtMetRate',
    tgt_avg_completion: 'analytics.leaderboard.tgtAvgCompletion',
    tgt_missed: 'analytics.leaderboard.tgtMissed',
  },
};
