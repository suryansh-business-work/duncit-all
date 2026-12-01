import type { PageCopy } from './types';

/**
 * Testing > Manual Tests. Testers and the apps under test are named by the data;
 * what a column means, priorities, types and report results are named here.
 */
export const MANUAL_TESTS_COPY: PageCopy = {
  kpis: {
    man_cases: { title: 'analytics.kpi.manCases', hint: 'analytics.kpi.manCasesHint' },
    man_pass_rate: { title: 'analytics.kpi.manPassRate', hint: 'analytics.kpi.manPassRateHint' },
    man_open_bugs: { title: 'analytics.kpi.manOpenBugs', hint: 'analytics.kpi.manOpenBugsHint' },
    man_overdue: { title: 'analytics.kpi.manOverdue', hint: 'analytics.kpi.manOverdueHint' },
    man_created: { title: 'analytics.kpi.manCreated', hint: 'analytics.kpi.manCreatedHint' },
    man_executed: { title: 'analytics.kpi.manExecuted', hint: 'analytics.kpi.manExecutedHint' },
    man_reports: { title: 'analytics.kpi.manReports', hint: 'analytics.kpi.manReportsHint' },
    man_clean_rate: { title: 'analytics.kpi.manCleanRate', hint: 'analytics.kpi.manCleanRateHint' },
    man_regressed: { title: 'analytics.kpi.manRegressed', hint: 'analytics.kpi.manRegressedHint' },
    man_new_failing: { title: 'analytics.kpi.manNewFailing', hint: 'analytics.kpi.manNewFailingHint' },
    man_fixed: { title: 'analytics.kpi.manFixed', hint: 'analytics.kpi.manFixedHint' },
  },
  trends: {
    man_activity: { title: 'analytics.trend.manActivity', hint: 'analytics.trend.manActivityHint' },
    man_report_results: { title: 'analytics.trend.manReportResults', hint: 'analytics.trend.manReportResultsHint' },
    man_test_changes: { title: 'analytics.trend.manTestChanges', hint: 'analytics.trend.manTestChangesHint' },
  },
  series: {
    man_reports_clean: 'analytics.series.manReportsClean',
    man_reports_regressed: 'analytics.series.manReportsRegressed',
  },
  breakdowns: {
    man_by_category: 'analytics.breakdown.manByCategory',
    man_by_priority: 'analytics.breakdown.manByPriority',
    man_by_type: 'analytics.breakdown.manByType',
    man_by_surface: 'analytics.breakdown.manBySurface',
    man_report_kind: 'analytics.breakdown.manReportKind',
    man_buckets: 'analytics.breakdown.manBuckets',
  },
  slices: {
    man_by_category: {
      TODO: 'analytics.slice.manTodo',
      IN_PROGRESS: 'analytics.slice.manInProgress',
      IN_REVIEW: 'analytics.slice.manInReview',
      PASSED: 'analytics.slice.manPassed',
      FAILED: 'analytics.slice.manFailed',
      BLOCKED: 'analytics.slice.manBlocked',
    },
    man_by_priority: {
      LOWEST: 'analytics.slice.manLowest',
      LOW: 'analytics.slice.manLow',
      MEDIUM: 'analytics.slice.manMedium',
      HIGH: 'analytics.slice.manHigh',
      HIGHEST: 'analytics.slice.manHighest',
    },
    man_by_type: {
      TEST_CASE: 'analytics.slice.manTestCase',
      BUG: 'analytics.slice.manBug',
      REGRESSION: 'analytics.slice.manRegression',
      EXPLORATORY: 'analytics.slice.manExploratory',
      TASK: 'analytics.slice.manTask',
    },
    man_report_kind: {
      UNIT: 'analytics.slice.manUnit',
      E2E: 'analytics.slice.manE2e',
    },
    man_buckets: {
      REGRESSED: 'analytics.slice.manRegressed',
      FIXED: 'analytics.slice.manFixed',
      STILL_FAILING: 'analytics.slice.manStillFailing',
      NEW_FAILING: 'analytics.slice.manNewFailing',
      NEW_TESTS: 'analytics.slice.manNewTests',
      REMOVED_TESTS: 'analytics.slice.manRemovedTests',
    },
  },
  leaderboards: {
    man_testers: {
      title: 'analytics.leaderboard.manTesters',
      hint: 'analytics.leaderboard.manTestersHint',
      name: 'analytics.leaderboard.manTester',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    man_assigned: 'analytics.leaderboard.manAssigned',
    man_passed: 'analytics.leaderboard.manPassed',
    man_failed: 'analytics.leaderboard.manFailed',
    man_blocked: 'analytics.leaderboard.manBlocked',
    man_executed: 'analytics.leaderboard.manExecuted',
  },
};
