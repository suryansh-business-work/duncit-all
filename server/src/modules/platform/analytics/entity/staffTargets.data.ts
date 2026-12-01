import type { Types } from 'mongoose';
import { eachMonthOfInterval, format, parseISO, subMonths } from 'date-fns';
import { fromZonedTime } from 'date-fns-tz';
import { hrJobIndex } from '@modules/hr/employee/employee.jobIndex';
import { EmployeeTargetModel } from '@modules/targets/employeeTarget/employeeTarget.model';
import { windowEndDayKey, type EmployeeTargetStatus, type ReminderWindow } from '@modules/targets/employeeTarget/employeeTarget.rules';
import { dayKeyIn, inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import { periodGroup, tallyOf, type CountRow, type PeriodDayKey, type Tally } from './aggregates';

/**
 * Everything the Staff Targets analytics page reads: the monthly targets set on
 * the Targets console and what employees reported against them. Deleted targets
 * are left out everywhere, as the console leaves them out.
 */

const LIVE = { live: true };
const REPORTED_STATUSES: readonly EmployeeTargetStatus[] = ['SUBMITTED', 'REVIEWED'];
const REPORTED = { ...LIVE, status: { $in: [...REPORTED_STATUSES] } };

const isMet = { $gte: ['$submission.completion_percent', 100] };
const metSum = { $sum: { $cond: [isMet, 1, 0] } };
const percentSum = { $sum: '$submission.completion_percent' };

/* ------------------------------ by day ------------------------------ */

export const setDays = (window: AnalyticsWindow) =>
  EmployeeTargetModel.aggregate<CountRow>([
    { $match: { ...LIVE, ...inEitherPeriod('created_at', window) } },
    periodGroup('created_at', window),
  ]);

export interface ReportDay {
  _id: PeriodDayKey;
  reported: number;
  met: number;
  percent_sum: number;
}

/** Reports by the day the employee last sent them. */
export const reportDays = (window: AnalyticsWindow) =>
  EmployeeTargetModel.aggregate<ReportDay>([
    { $match: { ...REPORTED, ...inEitherPeriod('submission.submitted_at', window) } },
    periodGroup('submission.submitted_at', window, { reported: { $sum: 1 }, met: metSum, percent_sum: percentSum }),
  ]);

export interface ReviewDay extends CountRow {
  /** Milliseconds from the report to its review, summed over the day's reviews. */
  wait_ms: number;
}

export const reviewDays = (window: AnalyticsWindow) =>
  EmployeeTargetModel.aggregate<ReviewDay>([
    { $match: { ...LIVE, status: 'REVIEWED', ...inEitherPeriod('review.reviewed_at', window) } },
    periodGroup('review.reviewed_at', window, {
      value: { $sum: 1 },
      wait_ms: { $sum: { $subtract: ['$review.reviewed_at', '$submission.submitted_at'] } },
    }),
  ]);

/* ------------------------------ due months ------------------------------ */

export interface DueMonth {
  month: string;
  /** The last day a report for the month is asked for. */
  day: string;
}

const monthOf = (date: Date, zone: string) => dayKeyIn(date, zone).slice(0, 7);

/** The months whose last day to report (the Targets settings' own rule) ended in `[from, to)`. */
export function monthsDueIn(from: Date, to: Date, zone: string, reminders: ReminderWindow): DueMonth[] {
  // Grace days put a month's last day in the month after it.
  const start = subMonths(parseISO(`${monthOf(from, zone)}-01`), 1);
  const end = parseISO(`${monthOf(to, zone)}-01`);
  return eachMonthOfInterval({ start, end }).flatMap((date) => {
    const month = format(date, 'yyyy-MM');
    const day = windowEndDayKey(month, reminders);
    if (!day) return [];
    const ended = fromZonedTime(`${day}T23:59:59.999`, zone);
    return ended >= from && ended < to ? [{ month, day }] : [];
  });
}

export interface DueRow {
  _id: string;
  due: number;
  missed: number;
}

/** How many targets each month had, and how many of them still have no report. */
export const dueTargets = (months: readonly DueMonth[]) =>
  EmployeeTargetModel.aggregate<DueRow>([
    { $match: { ...LIVE, month: { $in: months.map((due) => due.month) } } },
    {
      $group: {
        _id: '$month',
        due: { $sum: 1 },
        missed: { $sum: { $cond: [{ $eq: ['$status', 'ASSIGNED'] }, 1, 0] } },
      },
    },
  ]);

/* ------------------------------ splits ------------------------------ */

export interface PercentRow {
  _id: number;
  count: number;
}

export const reportsByPercent = (from: Date, to: Date) =>
  EmployeeTargetModel.aggregate<PercentRow>([
    { $match: { ...REPORTED, 'submission.submitted_at': inRange(from, to) } },
    tallyOf('$submission.completion_percent'),
  ]);

/** What goals set in the period are measured in. */
export const goalsByUnit = (from: Date, to: Date) =>
  EmployeeTargetModel.aggregate<Tally>([
    { $match: { ...LIVE, created_at: inRange(from, to) } },
    { $unwind: '$goals' },
    tallyOf({ $ifNull: ['$goals.unit', ''] }),
  ]);

export interface MonthRow {
  _id: string;
  reported: number;
  percent_sum: number;
}

/** The reports for each month the period touches, oldest month first. */
export const reportsByMonth = ({ from, to, zone }: AnalyticsWindow) =>
  EmployeeTargetModel.aggregate<MonthRow>([
    { $match: { ...REPORTED, month: { $gte: monthOf(from, zone), $lte: monthOf(to, zone) } } },
    { $group: { _id: '$month', reported: { $sum: 1 }, percent_sum: percentSum } },
    { $sort: { _id: 1 } },
  ]);

/* ------------------------------ departments ------------------------------ */

interface EmployeeRow {
  _id: Types.ObjectId;
  reported: number;
  met: number;
  percent_sum: number;
}

const reportsByEmployee = (from: Date, to: Date) =>
  EmployeeTargetModel.aggregate<EmployeeRow>([
    { $match: { ...REPORTED, 'submission.submitted_at': inRange(from, to) } },
    { $group: { _id: '$employee.user_id', reported: { $sum: 1 }, met: metSum, percent_sum: percentSum } },
  ]);

const missedByEmployee = (months: readonly DueMonth[]) =>
  EmployeeTargetModel.aggregate<{ _id: Types.ObjectId; missed: number }>([
    { $match: { ...LIVE, status: 'ASSIGNED', month: { $in: months.map((due) => due.month) } } },
    { $group: { _id: '$employee.user_id', missed: { $sum: 1 } } },
  ]);

export interface DepartmentRow {
  name: string;
  reported: number;
  met: number;
  percent_sum: number;
  missed: number;
}

/**
 * The period's reports and missed targets per department, by the department HR
 * has each person in now. Someone who has left, or whose record names no
 * department, is left out: there is no department to count them under.
 */
export async function departmentRows(from: Date, to: Date, months: readonly DueMonth[]): Promise<DepartmentRow[]> {
  const [reports, missed] = await Promise.all([reportsByEmployee(from, to), missedByEmployee(months)]);
  const parts = [
    ...reports.map((row) => ({ ...row, missed: 0 })),
    ...missed.map((row) => ({ ...row, reported: 0, met: 0, percent_sum: 0 })),
  ];
  const jobs = await hrJobIndex.byUserIds(parts.map((part) => part._id));
  const departments = new Map<string, DepartmentRow>();
  for (const part of parts) {
    const name = jobs.get(part._id.toHexString())?.department;
    if (!name) continue;
    const row = departments.get(name) ?? { name, reported: 0, met: 0, percent_sum: 0, missed: 0 };
    departments.set(name, {
      name,
      reported: row.reported + part.reported,
      met: row.met + part.met,
      percent_sum: row.percent_sum + part.percent_sum,
      missed: row.missed + part.missed,
    });
  }
  return [...departments.values()];
}
