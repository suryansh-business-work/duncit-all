import {
  MANUAL_TEST_CASE_TYPES,
  MANUAL_TEST_CATEGORIES,
  MANUAL_TEST_PRIORITIES,
  type ManualTestCategory,
} from '@modules/platform/manualTest/manualTest.constants';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import { REGRESSION_BUCKETS, REGRESSION_KINDS } from '@modules/platform/regressionReport/regressionReport.model';
import { splitPeriod, sumBy } from './aggregates';
import { consoleLink } from './links';
import { userNames } from './lookups';
import type { AnalyticsWindow } from './window';
import { breakdown, fixedSlices, topSlices, total, type AnalyticsBreakdown, type AnalyticsLeaderboard } from './shapes';
import type { CaseGroup, ExecutedDay, ReportDay } from './manualTests.data';

/** The Manual Tests page's splits and its ranking of testers. */

export const BOARD = consoleLink('tests', '/manual/board');
export const CASES = consoleLink('tests', '/manual/cases');
export const REPORTS = consoleLink('tests', '/regression/reports');

const PORTAL_NAMES = new Map(PORTAL_REGISTRY.map((portal) => [portal.key, portal.name]));

const countIn = (group: CaseGroup) => group.count;
export const casesIn = (cases: readonly CaseGroup[]) => total(cases.map(countIn));
export const inCategory = (cases: readonly CaseGroup[], category: ManualTestCategory) =>
  casesIn(cases.filter((group) => group.category === category));

type ReportField = Exclude<keyof ReportDay, '_id'>;

/** Every figure of the regression reports, as this period's line plus both periods' totals. */
export function reportTotals(rows: readonly ReportDay[], window: AnalyticsWindow) {
  const of = (field: ReportField) => splitPeriod(rows, window, (row) => row[field]);
  return {
    clean: of('clean'),
    regressedReports: of('regressed_reports'),
    regressed: of('regressed'),
    fixed: of('fixed'),
    stillFailing: of('still_failing'),
    newFailing: of('new_failing'),
    newTests: of('new_tests'),
    removedTests: of('removed_tests'),
  };
}

export type ReportTotals = ReturnType<typeof reportTotals>;

export function testBreakdowns(
  cases: readonly CaseGroup[],
  t: ReportTotals,
  kinds: ReadonlyMap<string, number>
): AnalyticsBreakdown[] {
  // A case in a removed column has no category left to be counted under.
  const placed = cases.flatMap((group) => (group.category ? [{ key: group.category, count: group.count }] : []));
  const byCategory = sumBy(placed, (row) => row.key, (row) => row.count);
  const byPriority = sumBy(cases, (group) => group.priority, countIn);
  const byType = sumBy(cases, (group) => group.type, countIn);
  const bySurface = sumBy(cases, (group) => group.surface, countIn);
  const named = [...bySurface.keys()].filter((key) => key !== 'none');
  const surfaceNames = new Map(named.map((key) => [key, PORTAL_NAMES.get(key) ?? key]));
  const buckets = new Map([
    ['REGRESSED', t.regressed.now],
    ['FIXED', t.fixed.now],
    ['STILL_FAILING', t.stillFailing.now],
    ['NEW_FAILING', t.newFailing.now],
    ['NEW_TESTS', t.newTests.now],
    ['REMOVED_TESTS', t.removedTests.now],
  ]);
  const live = { scope: 'ALL_TIME', link: BOARD } as const;
  const ordered = { ...live, ordered: true } as const;
  return [
    breakdown('man_by_category', fixedSlices(MANUAL_TEST_CATEGORIES, byCategory), ordered),
    breakdown('man_by_priority', fixedSlices(MANUAL_TEST_PRIORITIES, byPriority), ordered),
    breakdown('man_by_type', fixedSlices(MANUAL_TEST_CASE_TYPES, byType), live),
    breakdown('man_by_surface', topSlices(bySurface, surfaceNames), live),
    breakdown('man_report_kind', fixedSlices(REGRESSION_KINDS, kinds), { link: REPORTS }),
    breakdown('man_buckets', fixedSlices(REGRESSION_BUCKETS, buckets), { link: REPORTS }),
  ];
}

/** The ten testers with the most cases, how those stand, and what they ran in the period. */
export async function testerLeaderboard(
  cases: readonly CaseGroup[],
  executed: readonly ExecutedDay[]
): Promise<AnalyticsLeaderboard> {
  const assigned = cases.filter((group) => group.assignee !== 'none');
  const ran = sumBy(executed, (row) => row.assignee, (row) => row.value);
  const ranked = [...sumBy(assigned, (group) => group.assignee, countIn).entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10);
  const names = await userNames(ranked.map(([id]) => id));
  return {
    key: 'man_testers',
    columns: [
      { key: 'man_assigned', format: 'COUNT' },
      { key: 'man_passed', format: 'COUNT' },
      { key: 'man_failed', format: 'COUNT' },
      { key: 'man_blocked', format: 'COUNT' },
      { key: 'man_executed', format: 'COUNT' },
    ],
    link: BOARD,
    rows: ranked.map(([id, count]) => {
      const own = assigned.filter((group) => group.assignee === id);
      return {
        id,
        // A tester whose account is gone still has the cases.
        name: names.get(id) || id,
        caption: null,
        link: consoleLink('tests', `/manual/board?assignee=${id}`),
        values: [
          count,
          inCategory(own, 'PASSED'),
          inCategory(own, 'FAILED'),
          inCategory(own, 'BLOCKED'),
          ran.get(id) ?? 0,
        ],
      };
    }),
  };
}
