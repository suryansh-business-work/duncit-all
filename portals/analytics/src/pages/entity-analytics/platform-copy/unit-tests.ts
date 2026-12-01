import type { PageCopy } from './types';

/**
 * Testing > Unit Tests. Branches and workspaces are named by the data; outcomes,
 * triggers and workflows are named here.
 */
export const UNIT_TESTS_COPY: PageCopy = {
  kpis: {
    utr_runs: { title: 'analytics.kpi.utrRuns', hint: 'analytics.kpi.utrRunsHint' },
    utr_run_pass_rate: { title: 'analytics.kpi.utrRunPassRate', hint: 'analytics.kpi.utrRunPassRateHint' },
    utr_cancelled: { title: 'analytics.kpi.utrCancelled', hint: 'analytics.kpi.utrCancelledHint' },
    utr_tests: { title: 'analytics.kpi.utrTests', hint: 'analytics.kpi.utrTestsHint' },
    utr_test_pass_rate: { title: 'analytics.kpi.utrTestPassRate', hint: 'analytics.kpi.utrTestPassRateHint' },
    utr_failed_tests: { title: 'analytics.kpi.utrFailedTests', hint: 'analytics.kpi.utrFailedTestsHint' },
    utr_skipped_tests: { title: 'analytics.kpi.utrSkippedTests', hint: 'analytics.kpi.utrSkippedTestsHint' },
    utr_suites_failed: { title: 'analytics.kpi.utrSuitesFailed', hint: 'analytics.kpi.utrSuitesFailedHint' },
    utr_avg_duration: { title: 'analytics.kpi.utrAvgDuration', hint: 'analytics.kpi.utrAvgDurationHint' },
    utr_line_coverage: { title: 'analytics.kpi.utrLineCoverage', hint: 'analytics.kpi.utrLineCoverageHint' },
  },
  trends: {
    utr_runs: { title: 'analytics.trend.utrRuns', hint: 'analytics.trend.utrRunsHint' },
    utr_results: { title: 'analytics.trend.utrResults', hint: 'analytics.trend.utrResultsHint' },
    utr_duration: { title: 'analytics.trend.utrDuration', hint: 'analytics.trend.utrDurationHint' },
  },
  series: {
    utr_runs_passed: 'analytics.series.utrRunsPassed',
    utr_runs_failed: 'analytics.series.utrRunsFailed',
    utr_tests_passed: 'analytics.series.utrTestsPassed',
  },
  breakdowns: {
    utr_status: 'analytics.breakdown.utrStatus',
    utr_trigger: 'analytics.breakdown.utrTrigger',
    utr_workflow: 'analytics.breakdown.utrWorkflow',
    utr_branch: 'analytics.breakdown.utrBranch',
    utr_workspace_status: 'analytics.breakdown.utrWorkspaceStatus',
    utr_failures: 'analytics.breakdown.utrFailures',
  },
  slices: {
    utr_status: {
      QUEUED: 'analytics.slice.utrQueued',
      RUNNING: 'analytics.slice.utrRunning',
      PASSED: 'analytics.slice.utrPassed',
      FAILED: 'analytics.slice.utrFailed',
      CANCELLED: 'analytics.slice.utrCancelled',
    },
    utr_trigger: {
      PUSH: 'analytics.slice.utrPush',
      SCHEDULE: 'analytics.slice.utrSchedule',
      PORTAL: 'analytics.slice.utrPortal',
      MANUAL: 'analytics.slice.utrManual',
    },
    utr_workflow: {
      SONAR: 'analytics.slice.utrSonar',
      COVERAGE: 'analytics.slice.utrCoverage',
    },
    utr_workspace_status: {
      PASSED: 'analytics.slice.utrWorkspacePassed',
      FAILED: 'analytics.slice.utrWorkspaceFailed',
      ERROR: 'analytics.slice.utrWorkspaceError',
      REUSED: 'analytics.slice.utrWorkspaceReused',
      NO_TESTS: 'analytics.slice.utrWorkspaceNoTests',
    },
  },
  leaderboards: {
    utr_workspaces: {
      title: 'analytics.leaderboard.utrWorkspaces',
      hint: 'analytics.leaderboard.utrWorkspacesHint',
      name: 'analytics.leaderboard.utrWorkspace',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    utr_times_run: 'analytics.leaderboard.utrTimesRun',
    utr_run_pass_rate: 'analytics.leaderboard.utrRunPassRate',
    utr_failed_tests: 'analytics.leaderboard.utrFailedTests',
    utr_avg_duration: 'analytics.leaderboard.utrAvgDuration',
    utr_line_coverage: 'analytics.leaderboard.utrLineCoverage',
  },
};
