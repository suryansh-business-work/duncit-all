/**
 * HR leave for the page specs: a request, a balance sheet and the Apollo
 * responses the decision dialog and the profile's Leave tab ask for.
 */
import type { MockedResponse } from '@apollo/client/testing';
import {
  ADJUST_HR_LEAVE_BALANCE,
  CANCEL_HR_LEAVE_REQUEST,
  DECIDE_LEAVE_REQUEST,
  HR_HOLIDAYS,
  HR_LEAVE_BALANCES,
  HR_LEAVE_REQUESTS_TABLE,
  HR_LEAVE_SETTINGS,
  HR_LEAVE_TYPES,
  REMOVE_HR_HOLIDAY,
  SAVE_HR_HOLIDAY,
  SAVE_HR_LEAVE_TYPE,
  UPDATE_HR_LEAVE_SETTINGS,
  type LeaveRequestRow,
  type LeaveTypeRecord,
} from '../../src/pages/leave/queries';
import { STUB_PAGE_VARIABLES } from './table-stub';

const always = { maxUsageCount: Number.POSITIVE_INFINITY };

export const casualLeaveType = (over: Partial<LeaveTypeRecord> = {}): LeaveTypeRecord =>
  ({
    __typename: 'HrLeaveType',
    id: 'lt1',
    name: 'Casual leave',
    code: 'CL',
    paid: true,
    annual_quota: 12,
    accrual: 'MONTHLY',
    carry_forward_max: 0,
    allow_half_day: true,
    active: true,
    ...over,
  }) as LeaveTypeRecord;

export const leaveTypesMock = (types: LeaveTypeRecord[]): MockedResponse => ({
  request: { query: HR_LEAVE_TYPES, variables: { include_inactive: true } },
  result: { data: { hrLeaveTypes: types } },
  ...always,
});

export const saveLeaveTypeMock = (variables: { id: string | null; input: Omit<LeaveTypeRecord, 'id'> }, result: () => unknown): MockedResponse => ({
  request: { query: SAVE_HR_LEAVE_TYPE, variables },
  result,
});

export const holidaysMock = (year: number, holidays: { id: string; date: string; name: string }[]): MockedResponse => ({
  request: { query: HR_HOLIDAYS, variables: { year } },
  result: { data: { hrHolidays: holidays.map((h) => ({ __typename: 'HrHoliday', ...h })) } },
  ...always,
});

export const saveHolidayMock = (variables: { id: string | null; input: { date: string; name: string } }, result: () => unknown): MockedResponse => ({
  request: { query: SAVE_HR_HOLIDAY, variables },
  result,
});

export const removeHolidayMock = (id: string, result: () => unknown): MockedResponse => ({
  request: { query: REMOVE_HR_HOLIDAY, variables: { id } },
  result,
});

const LEAVE_SETTINGS = { __typename: 'HrLeaveSettings', weekly_off_days: [0], leave_year_start_month: 4, backdate_days: 7, current_leave_year: 2026 };

export const leaveSettingsMock = (): MockedResponse => ({
  request: { query: HR_LEAVE_SETTINGS },
  result: { data: { hrLeaveSettings: LEAVE_SETTINGS } },
  ...always,
});

export const updateLeaveSettingsMock = (input: { weekly_off_days: number[]; leave_year_start_month: number; backdate_days: number }, result: () => unknown): MockedResponse => ({
  request: { query: UPDATE_HR_LEAVE_SETTINGS, variables: { input } },
  result,
});

/** What updateHrLeaveSettings answers with. */
export const leaveSettingsAnswer = (over: Record<string, unknown> = {}) => ({ data: { updateHrLeaveSettings: { ...LEAVE_SETTINGS, ...over } } });

export const leaveRequestsTableMock = (rows: LeaveRequestRow[]): MockedResponse => ({
  request: { query: HR_LEAVE_REQUESTS_TABLE, variables: STUB_PAGE_VARIABLES },
  result: { data: { hrLeaveRequestsTable: { __typename: 'HrLeaveRequestTablePage', total: rows.length, page: 1, page_size: 100, rows } } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

export function leaveRequestRecord(over: Partial<LeaveRequestRow> = {}): LeaveRequestRow {
  return {
    __typename: 'HrLeaveRequest',
    id: 'lr1',
    employee_name: 'Meera Nair',
    employee_code: 'EMP-0001',
    leave_type_name: 'Casual leave',
    paid: true,
    start_date: '2026-12-14',
    end_date: '2026-12-16',
    half_day: null,
    days: 3,
    reason: 'Family wedding',
    status: 'PENDING',
    routed_to_hr: true,
    decided_by: null,
    decision_note: null,
    cancellation_note: null,
    created_at: '2026-11-27T09:00:00.000Z',
    ...over,
  } as LeaveRequestRow;
}

export const cancelLeaveMock = (variables: { id: string; note: string }, result: () => unknown): MockedResponse => ({
  request: { query: CANCEL_HR_LEAVE_REQUEST, variables },
  result,
});

export const decideLeaveMock = (variables: { id: string; approve: boolean; note: string | null }, result: () => unknown): MockedResponse => ({
  request: { query: DECIDE_LEAVE_REQUEST, variables },
  result,
});

const leaveType = (id: string, name: string, paid: boolean) => ({ __typename: 'HrLeaveType', id, name, paid });

const THIS_YEARS_ADJUSTMENTS = [
  { __typename: 'HrLeaveAdjustment', id: 'la1', leave_type_name: 'Casual leave', days: 1, note: 'Worked on Diwali', by: 'Asha Iyer', created_at: '2026-11-02T10:00:00.000Z' },
  { __typename: 'HrLeaveAdjustment', id: 'la2', leave_type_name: 'Casual leave', days: -0.5, note: 'Counted twice', by: 'Ravi Menon', created_at: null },
];

/**
 * Casual leave with days left, and unpaid leave, which keeps no balance. The
 * current leave year (no `year` asked for) carries HR's adjustments; a year
 * picked explicitly has none.
 */
export const leaveBalancesMock = (employeeId: string, year: number | null = null): MockedResponse => ({
  request: { query: HR_LEAVE_BALANCES, variables: { employee_id: employeeId, year } },
  result: {
    data: {
      hrLeaveBalances: {
        __typename: 'HrLeaveBalanceSheet',
        employee_id: employeeId,
        year: year ?? 2026,
        balances: [
          { __typename: 'HrLeaveBalance', leave_type: leaveType('lt1', 'Casual leave', true), granted: 12, carried: 2, adjusted: 1, taken: 4, pending: 1.5, available: 9.5 },
          { __typename: 'HrLeaveBalance', leave_type: leaveType('lt9', 'Unpaid leave', false), granted: 0, carried: 0, adjusted: 0, taken: 2, pending: 0, available: null },
        ],
        adjustments: year === null ? THIS_YEARS_ADJUSTMENTS : [],
      },
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

export const adjustLeaveMock = (
  input: { employee_id: string; leave_type_id: string; leave_year: number; days: number; note: string },
  result: () => unknown
): MockedResponse => ({
  request: { query: ADJUST_HR_LEAVE_BALANCE, variables: { input } },
  result,
});
