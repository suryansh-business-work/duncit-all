import type { Types } from 'mongoose';
import { ManualTestCaseModel, ManualTestColumnModel } from '@modules/platform/manualTest/manualTest.model';
import {
  EXECUTED_CATEGORIES,
  type ManualTestCaseType,
  type ManualTestCategory,
  type ManualTestPriority,
} from '@modules/platform/manualTest/manualTest.constants';
import {
  RegressionReportModel,
  type RegressionKind,
} from '@modules/platform/regressionReport/regressionReport.model';
import { refKey } from './lookups';
import { inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, type CountRow, type PeriodDayKey } from './aggregates';

/**
 * What the Manual Tests analytics page reads: the cases on the Tests console's
 * board, told apart by what their column means rather than what it is called,
 * and the regression reports built after each automated run.
 */

/* ---------------------------------- cases -------------------------------- */

interface CaseGroupRow {
  _id: {
    column: Types.ObjectId;
    priority: ManualTestPriority;
    type: ManualTestCaseType;
    surface: string;
    assignee: Types.ObjectId | null;
  };
  count: number;
}

/** Cases that share everything the page splits them by. */
export interface CaseGroup {
  /** What the column means; null for a column that has been removed. */
  category: ManualTestCategory | null;
  priority: ManualTestPriority;
  type: ManualTestCaseType;
  /** The console or app the case is about, `none` when it names none. */
  surface: string;
  /** The assignee's id, `none` for a case nobody has. */
  assignee: string;
  count: number;
}

const caseGroups = () =>
  ManualTestCaseModel.aggregate<CaseGroupRow>([
    {
      $group: {
        _id: {
          column: '$column_id',
          priority: '$priority',
          type: '$type',
          surface: { $ifNull: ['$surface', ''] },
          assignee: { $ifNull: ['$assignee_id', null] },
        },
        count: { $sum: 1 },
      },
    },
  ]);

const boardColumns = () =>
  ManualTestColumnModel.find()
    .select('category')
    .lean<Array<{ _id: Types.ObjectId; category: ManualTestCategory }>>();

/** Cases due on a day before `today` that are not in a passed or failed column. One due today is not late yet. */
const countOverdue = (done: readonly Types.ObjectId[], today: Date) =>
  ManualTestCaseModel.countDocuments({ due_date: { $lt: today }, column_id: { $nin: done } });

/** The whole board as it stands. */
export async function loadBoard(today: Date): Promise<{ cases: CaseGroup[]; overdue: number }> {
  const [columns, rows] = await Promise.all([boardColumns(), caseGroups()]);
  const categories = new Map(columns.map((column) => [column._id.toHexString(), column.category]));
  const done = columns.filter((column) => EXECUTED_CATEGORIES.has(column.category)).map((column) => column._id);
  return {
    cases: rows.map(({ _id, count }) => ({
      category: categories.get(_id.column.toHexString()) ?? null,
      priority: _id.priority,
      type: _id.type,
      surface: _id.surface || 'none',
      assignee: refKey(_id.assignee),
      count,
    })),
    overdue: await countOverdue(done, today),
  };
}

export const loadCreated = (window: AnalyticsWindow) =>
  ManualTestCaseModel.aggregate<CountRow>(perDay('created_at', window));

interface ExecutedRow {
  _id: { day: string; assignee: Types.ObjectId | null };
  value: number;
}

export interface ExecutedDay {
  day: string;
  assignee: string;
  value: number;
}

/**
 * Cases by the day they last landed in a passed or failed column. Only the
 * last time is kept, so a case run again leaves the period it was first run
 * in: an earlier period is never complete, and there is no comparison.
 */
export async function loadExecuted(window: AnalyticsWindow): Promise<ExecutedDay[]> {
  const rows = await ManualTestCaseModel.aggregate<ExecutedRow>([
    { $match: { executed_at: inRange(window.from, window.to) } },
    {
      $group: {
        _id: {
          day: { $dateToString: { format: '%Y-%m-%d', date: '$executed_at', timezone: window.zone } },
          assignee: { $ifNull: ['$assignee_id', null] },
        },
        value: { $sum: 1 },
      },
    },
  ]);
  return rows.map(({ _id, value }) => ({ day: _id.day, assignee: refKey(_id.assignee), value }));
}

/* ---------------------------- regression reports -------------------------- */

const isStatus = (status: string) => ({ $sum: { $cond: [{ $eq: ['$status', status] }, 1, 0] } });

/** Reports per day with what they found, summed. */
export interface ReportDay {
  _id: PeriodDayKey;
  clean: number;
  regressed_reports: number;
  regressed: number;
  fixed: number;
  still_failing: number;
  new_failing: number;
  new_tests: number;
  removed_tests: number;
}

/** A report still being built is not one anybody can read yet. */
const READY = { $match: { state: 'READY' } };

export const loadReports = (window: AnalyticsWindow) =>
  RegressionReportModel.aggregate<ReportDay>([
    READY,
    ...perDay('created_at', window, {
      clean: isStatus('CLEAN'),
      regressed_reports: isStatus('REGRESSED'),
      regressed: { $sum: '$counts.regressed' },
      fixed: { $sum: '$counts.fixed' },
      still_failing: { $sum: '$counts.still_failing' },
      new_failing: { $sum: '$counts.new_failing' },
      new_tests: { $sum: '$counts.new_tests' },
      removed_tests: { $sum: '$counts.removed_tests' },
    }),
  ]);

export const loadReportKinds = (from: Date, to: Date) =>
  RegressionReportModel.aggregate<{ _id: RegressionKind; count: number }>([
    { $match: { state: 'READY', created_at: inRange(from, to) } },
    tallyOf('$kind'),
  ]);
