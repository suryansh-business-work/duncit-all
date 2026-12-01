import { differenceInMonths, parseISO } from 'date-fns';
import { HrEmployeeModel } from '@modules/hr/employee/employee.model';
import { HrLeaveRequestModel } from '@modules/hr/leave/leave.model';
import { HrBankChangeRequestModel } from '@modules/hr/bankRequest/bankRequest.model';
import { dayKeyIn, inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import { perDay, periodGroup, tallyOf, whenTrue, type CountRow, type PeriodDayKey, type Tally } from './aggregates';

/**
 * Everything the HR analytics page reads: head counts and days, never a salary,
 * a bank detail or anything about one person.
 *
 * HR keeps its dates as calendar days in the admin's zone. A day belongs to the
 * period it begins in, so it is never counted in both a period and the one
 * before.
 */

/** The calendar days that begin in `[from, to)`: after `after`, up to and including `until`. */
export interface DaySpan {
  after: string;
  until: string;
}

export const daySpan = (from: Date, to: Date, zone: string): DaySpan => ({
  after: dayKeyIn(new Date(from.getTime() - 1), zone),
  until: dayKeyIn(new Date(to.getTime() - 1), zone),
});

const dayIn = ({ after, until }: DaySpan) => ({ $gt: after, $lte: until });
const dayIsIn = (field: string, { after, until }: DaySpan) => ({ $and: [{ $gt: [field, after] }, { $lte: [field, until] }] });

const CURRENT = { status: { $ne: 'EXITED' } };

/* ------------------------------ the team ------------------------------ */

export interface DepartmentRow {
  _id: string | null;
  headcount: number;
  on_notice: number;
  joiners: number;
  leavers: number;
}

/** Every department: who works there now, and who joined or left it in the span. */
export const departmentRows = (span: DaySpan) =>
  HrEmployeeModel.aggregate<DepartmentRow>([
    {
      $group: {
        _id: { $ifNull: ['$job.department', null] },
        headcount: whenTrue({ $ne: ['$status', 'EXITED'] }),
        on_notice: whenTrue({ $eq: ['$status', 'ON_NOTICE'] }),
        joiners: whenTrue(dayIsIn('$job.date_of_joining', span)),
        leavers: whenTrue({ $and: [{ $eq: ['$status', 'EXITED'] }, dayIsIn('$exit.last_working_day', span)] }),
      },
    },
  ]);

export interface DayCount {
  _id: string;
  value: number;
}

export const joinerDays = (span: DaySpan) =>
  HrEmployeeModel.aggregate<DayCount>([
    { $match: { 'job.date_of_joining': dayIn(span) } },
    { $group: { _id: '$job.date_of_joining', value: { $sum: 1 } } },
  ]);

export const leaverDays = (span: DaySpan) =>
  HrEmployeeModel.aggregate<DayCount>([
    { $match: { status: 'EXITED', 'exit.last_working_day': dayIn(span) } },
    { $group: { _id: '$exit.last_working_day', value: { $sum: 1 } } },
  ]);

export const employmentTypes = () => HrEmployeeModel.aggregate<Tally>([{ $match: CURRENT }, tallyOf('$job.employment_type')]);

/** How long everyone working now has been here, in whole months. A joiner still to come has been here for none. */
export async function tenureMonths(today: string): Promise<number[]> {
  const dates = await HrEmployeeModel.aggregate<Tally>([{ $match: CURRENT }, tallyOf('$job.date_of_joining')]);
  return dates.flatMap((row) => {
    const months = Math.max(0, differenceInMonths(parseISO(today), parseISO(row._id)));
    return Array.from({ length: row.count }, () => months);
  });
}

/* ------------------------------ leave ------------------------------ */

export const leaveRequestDays = (window: AnalyticsWindow) =>
  HrLeaveRequestModel.aggregate<CountRow>(perDay('created_at', window));

export const leaveStatuses = (from: Date, to: Date) =>
  HrLeaveRequestModel.aggregate<Tally>([{ $match: { created_at: inRange(from, to) } }, tallyOf('$status')]);

export interface DecisionDay {
  _id: PeriodDayKey;
  decided: number;
  approved: number;
  /** Milliseconds from the request to its decision, summed over the day's decisions. */
  wait_ms: number;
}

/** Requests decided in either period whose decision still stands: a cancelled one is neither. */
export const leaveDecisions = (window: AnalyticsWindow) =>
  HrLeaveRequestModel.aggregate<DecisionDay>([
    { $match: { status: { $in: ['APPROVED', 'REJECTED'] }, ...inEitherPeriod('decision.at', window) } },
    periodGroup('decision.at', window, {
      decided: { $sum: 1 },
      approved: whenTrue({ $eq: ['$status', 'APPROVED'] }),
      wait_ms: { $sum: { $subtract: ['$decision.at', '$created_at'] } },
    }),
  ]);

export interface LeaveDay {
  _id: { date: string; type: string };
  days: number;
}

/** Approved leave by the day it is taken on, so a request that spans two periods is split between them. */
export const approvedLeaveDays = (span: DaySpan) =>
  HrLeaveRequestModel.aggregate<LeaveDay>([
    { $match: { status: 'APPROVED', start_date: { $lte: span.until }, end_date: { $gt: span.after } } },
    { $unwind: '$day_breakdown' },
    { $match: { 'day_breakdown.date': dayIn(span) } },
    {
      $group: {
        _id: { date: '$day_breakdown.date', type: '$leave_type_name' },
        days: { $sum: '$day_breakdown.days' },
      },
    },
  ]);

export const pendingLeave = () => HrLeaveRequestModel.countDocuments({ status: 'PENDING' });

/* ------------------------------ bank changes ------------------------------ */

export const bankRequestDays = (window: AnalyticsWindow) =>
  HrBankChangeRequestModel.aggregate<CountRow>(perDay('created_at', window));

export const bankStatuses = (from: Date, to: Date) =>
  HrBankChangeRequestModel.aggregate<Tally>([{ $match: { created_at: inRange(from, to) } }, tallyOf('$status')]);

export const pendingBank = () => HrBankChangeRequestModel.countDocuments({ status: 'PENDING' });
