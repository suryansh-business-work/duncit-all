import { countOf, splitPeriod } from './aggregates';
import { consoleLink } from './links';
import { dayKeyIn, seriesFromDays, type AnalyticsWindow } from './window';
import {
  countMap,
  kpi,
  linkEverything,
  pct,
  total,
  trend,
  type AnalyticsKpi,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  loadBoard,
  loadCreated,
  loadExecuted,
  loadReportKinds,
  loadReports,
  type ExecutedDay,
} from './manualTests.data';
import {
  BOARD,
  CASES,
  casesIn,
  inCategory,
  REPORTS,
  reportTotals,
  testBreakdowns,
  testerLeaderboard,
  type ReportTotals,
} from './manualTests.sections';

/**
 * Analytics > Testing > Manual Tests: how many cases the board holds, how many
 * pass, what testers got through, and what the regression reports found after
 * the automated runs.
 */

const PERCENT = { format: 'PERCENT' } as const;
const LOWER = { higherIsBetter: false } as const;

type Board = Awaited<ReturnType<typeof loadBoard>>;

/** The board as it stands: no comparison, except for what was added. */
function boardKpis({ cases, overdue }: Board): AnalyticsKpi[] {
  const passed = inCategory(cases, 'PASSED');
  const bugs = cases.filter((group) => group.type === 'BUG' && group.category !== null);
  const openBugs = casesIn(bugs.filter((group) => group.category !== 'PASSED'));
  return [
    kpi('man_cases', casesIn(cases), null, { link: CASES }),
    kpi('man_pass_rate', pct(passed, passed + inCategory(cases, 'FAILED')), null, { ...PERCENT, link: BOARD }),
    kpi('man_open_bugs', openBugs, null, { ...LOWER, link: consoleLink('tests', '/manual/board?type=BUG') }),
    kpi('man_overdue', overdue, null, { ...LOWER, link: CASES }),
  ];
}

/** Reports of one period, and how many of them found nothing wrong. */
function reportFigures(t: ReportTotals, period: 'now' | 'before') {
  const reports = t.clean[period] + t.regressedReports[period];
  return { reports, clean: pct(t.clean[period], reports) };
}

function reportKpis(t: ReportTotals): AnalyticsKpi[] {
  const now = reportFigures(t, 'now');
  const before = reportFigures(t, 'before');
  const link = REPORTS;
  return [
    kpi('man_reports', now.reports, before.reports, { link }),
    kpi('man_clean_rate', now.clean, before.clean, { ...PERCENT, link }),
    kpi('man_regressed', t.regressed.now, t.regressed.before, { ...LOWER, link }),
    kpi('man_new_failing', t.newFailing.now, t.newFailing.before, { ...LOWER, link }),
    kpi('man_fixed', t.fixed.now, t.fixed.before, { link }),
  ];
}

function testTrends(
  created: readonly number[],
  executed: readonly ExecutedDay[],
  t: ReportTotals,
  window: AnalyticsWindow
): AnalyticsTrend[] {
  const landed = seriesFromDays(executed.map((row) => ({ _id: row.day, value: row.value })), window);
  return [
    trend(
      'man_activity',
      window,
      [
        { key: 'man_created', values: [...created] },
        { key: 'man_executed', values: landed },
      ],
      'COUNT',
      CASES
    ),
    trend(
      'man_report_results',
      window,
      [
        { key: 'man_reports_clean', values: t.clean.series },
        { key: 'man_reports_regressed', values: t.regressedReports.series },
      ],
      'COUNT',
      REPORTS
    ),
    trend(
      'man_test_changes',
      window,
      [
        { key: 'man_regressed', values: t.regressed.series },
        { key: 'man_new_failing', values: t.newFailing.series },
        { key: 'man_fixed', values: t.fixed.series },
      ],
      'COUNT',
      REPORTS
    ),
  ];
}

/** Due dates are stored as the plain day, so they are compared with the plain day it is in the admin's zone. */
const todayIn = (zone: string) => new Date(`${dayKeyIn(new Date(), zone)}T00:00:00.000Z`);

export async function manualTestsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [board, createdRows, executed, reportRows, kinds] = await Promise.all([
    loadBoard(todayIn(window.zone)),
    loadCreated(window),
    loadExecuted(window),
    loadReports(window),
    loadReportKinds(window.from, window.to),
  ]);
  const created = splitPeriod(createdRows, window, countOf);
  const reports = reportTotals(reportRows, window);
  return linkEverything(
    {
      kpis: [
        ...boardKpis(board),
        kpi('man_created', created.now, created.before, { link: CASES }),
        kpi('man_executed', total(executed.map((row) => row.value)), null, { link: CASES }),
        ...reportKpis(reports),
      ],
      trends: testTrends(created.series, executed, reports, window),
      breakdowns: testBreakdowns(board.cases, reports, countMap(kinds)),
      leaderboard: await testerLeaderboard(board.cases, executed),
    },
    BOARD
  );
}
