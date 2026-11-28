import { vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MY_PAYSLIP, MY_PAYSLIP_PDF, MY_PAYSLIPS, type PayslipDetail, type PayslipSummary } from '../../src/pages/payslips/queries';
import {
  MY_LEAVE_OVERVIEW,
  MY_LEAVE_REQUESTS_TABLE,
  MY_TEAM_LEAVE_REQUESTS_TABLE,
  type LeaveOverviewRecord,
  type LeaveRequestRow,
} from '../../src/pages/leave/queries';
import { MY_HR_CALENDAR, type CalendarEvent, type CalendarMonth } from '../../src/pages/calendar/queries';
import { MY_BANK_ACCOUNT, type BankAccountRecord, type BankChangeRecord } from '../../src/pages/bank-account/queries';

/**
 * Payslip, leave, calendar and bank-account mocks for the Employee console's
 * own HR screens. Every object carries `__typename`, exactly as the queries
 * read it back, so MockedProvider's cache behaves as in production.
 */
const ISO = '2026-11-20T06:00:00.000Z';
const forever = { maxUsageCount: Number.POSITIVE_INFINITY };

/** A mutation mock whose answer is a spy, so a test can check it was sent with exactly these variables. */
export const mutationMock = (query: MockedResponse['request']['query'], variables: Record<string, unknown>, data: Record<string, unknown>) => {
  const answer = vi.fn(() => ({ data }));
  return { mock: { request: { query, variables }, result: answer } as MockedResponse, answer };
};

// ---- Payslips -----------------------------------------------------------------

export const makePayslipSummary = (over: Partial<PayslipSummary> = {}) => ({
  __typename: 'MyPayslip',
  id: 'ps-11',
  month: '2026-11',
  currency: 'INR',
  net: 84250.5,
  status: 'PAID' as PayslipSummary['status'],
  pay_on: '2026-11-30',
  ...over,
});

const amount = (label: string, monthly: number, actual = monthly) => ({ __typename: 'HrPayrollAmount', label, monthly_amount: monthly, amount: actual });

export const makePayslip = (over: Partial<PayslipDetail> = {}) => ({
  ...makePayslipSummary(),
  days_in_month: 30,
  payable_days: 28,
  lop_days: 2,
  earnings: [amount('Basic', 50000, 46666.67), amount('HRA', 20000)],
  variable: [
    { __typename: 'HrPayrollVariable', target_id: 'tgt-10', target_month: '2026-10', label: 'Sales incentive', completion_percent: 80, amount: 8000 },
  ],
  deductions: [amount('Provident fund', 1800)],
  employer: [amount('Employer PF', 1800)],
  adjustments: [{ __typename: 'HrPayrollAdjustment', id: 'adj-1', label: 'Laptop allowance', type: 'EARNING', amount: 2000, note: 'Approved by HR' }],
  gross: 76666.67,
  deductions_total: 1800,
  employer_total: 1800,
  paid_at: ISO,
  reference: 'UTR123456',
  bank_last4: '9012',
  ...over,
});

export const myPayslipsMock = (rows: unknown[]): MockedResponse => ({ request: { query: MY_PAYSLIPS }, result: { data: { myPayslips: rows } }, ...forever });
export const myPayslipsErrorMock = (): MockedResponse => ({ request: { query: MY_PAYSLIPS }, result: { errors: [{ message: 'boom' }] } });
export const myPayslipMock = (payslip: unknown, id = 'ps-11'): MockedResponse => ({
  request: { query: MY_PAYSLIP, variables: { id } },
  result: { data: { myPayslip: payslip } },
  ...forever,
});
export const myPayslipErrorMock = (id = 'ps-11'): MockedResponse => ({
  request: { query: MY_PAYSLIP, variables: { id } },
  result: { errors: [{ message: 'Not found', extensions: { code: 'NOT_FOUND' } }] },
});
export const myPayslipPdfMock =(base64: string, id = 'ps-11'): MockedResponse => ({
  request: { query: MY_PAYSLIP_PDF, variables: { id } },
  result: { data: { myPayslipPdfBase64: base64 } },
});

// ---- Leave --------------------------------------------------------------------

const leaveType = (id: string, name: string, paid: boolean) => ({ __typename: 'HrLeaveType', id, name, paid });

export const makeOverview = (over: Partial<LeaveOverviewRecord> = {}) => ({
  __typename: 'MyLeaveOverview',
  employee_id: 'emp-1',
  can_apply: true,
  leave_year: 2026,
  leave_year_from: '2026-01-01',
  leave_year_to: '2026-12-31',
  weekly_off_days: [0, 6],
  backdate_days: 7,
  types: [
    { ...leaveType('lt-cl', 'Casual leave', true), allow_half_day: true },
    { ...leaveType('lt-lwp', 'Leave without pay', false), allow_half_day: false },
  ],
  balances: [
    { __typename: 'HrLeaveBalance', leave_type: leaveType('lt-cl', 'Casual leave', true), year: 2026, granted: 12, taken: 3, pending: 1, available: 8 },
    { __typename: 'HrLeaveBalance', leave_type: leaveType('lt-lwp', 'Leave without pay', false), year: 2026, granted: 0, taken: 2, pending: 0, available: null },
  ],
  upcoming: [
    { __typename: 'HrLeaveRequest', id: 'lr-up', leave_type_name: 'Casual leave', start_date: '2026-12-22', end_date: '2026-12-24', half_day: null, days: 3, status: 'APPROVED' },
    { __typename: 'HrLeaveRequest', id: 'lr-up2', leave_type_name: 'Sick leave', start_date: '2027-01-05', end_date: '2027-01-05', half_day: 'FIRST_HALF', days: 0.5, status: 'PENDING' },
  ],
  is_manager: false,
  team_pending: 0,
  ...over,
});

export const makeLeaveRow = (over: Partial<LeaveRequestRow> = {}) => ({
  __typename: 'HrLeaveRequest',
  id: 'lr-1',
  employee_name: 'Priya Rao',
  employee_code: 'EMP-0007',
  leave_type_name: 'Casual leave',
  paid: true,
  start_date: '2026-12-22',
  end_date: '2026-12-24',
  half_day: null,
  days: 3,
  reason: 'Family visit',
  status: 'PENDING' as LeaveRequestRow['status'],
  decision_note: null,
  can_cancel: true,
  created_at: ISO,
  ...over,
});

export const myLeaveOverviewMock = (overview: unknown): MockedResponse => ({
  request: { query: MY_LEAVE_OVERVIEW },
  result: { data: { myLeaveOverview: overview } },
  ...forever,
});

const tablePage = (rows: unknown[]) => ({ __typename: 'HrLeaveRequestTablePage', total: rows.length, rows });
export const myLeaveRequestsMock = (rows: unknown[]): MockedResponse => ({
  request: { query: MY_LEAVE_REQUESTS_TABLE, variables: () => true },
  result: { data: { myLeaveRequestsTable: tablePage(rows) } },
  ...forever,
});
export const myTeamLeaveRequestsMock = (rows: unknown[]): MockedResponse => ({
  request: { query: MY_TEAM_LEAVE_REQUESTS_TABLE, variables: () => true },
  result: { data: { myTeamLeaveRequestsTable: tablePage(rows) } },
  ...forever,
});

// ---- Calendar -----------------------------------------------------------------

export const calendarEvent = (over: Partial<CalendarEvent> & Pick<CalendarEvent, 'kind'>) => ({
  __typename: 'HrCalendarEvent',
  start_date: '2026-11-14',
  end_date: '2026-11-14',
  name: null,
  detail: null,
  status: null,
  half_day: null,
  ref_month: null,
  ...over,
});

export const myHrCalendarMock = (month: string, events: unknown[], over: Partial<CalendarMonth> = {}): MockedResponse => ({
  request: { query: MY_HR_CALENDAR, variables: { month } },
  result: { data: { myHrCalendar: { __typename: 'MyHrCalendar', month, weekly_off_days: [0], events, ...over } } },
  ...forever,
});

// ---- Bank account -------------------------------------------------------------

export const makeBankChange = (over: Partial<BankChangeRecord> = {}) => ({
  __typename: 'HrBankChangeRequest',
  id: 'bc-1',
  account_holder_name: 'Meera Nair',
  account_number_masked: '•••• 4321',
  ifsc: 'ICIC0000123',
  bank_name: 'ICICI Bank',
  note: null,
  status: 'PENDING' as BankChangeRecord['status'],
  decision_note: null,
  decided_at: null,
  created_at: ISO,
  ...over,
});

export const makeBankAccount = (over: Partial<BankAccountRecord> = {}) => ({
  __typename: 'MyBankAccount',
  current: {
    __typename: 'HrBankSummary',
    account_holder_name: 'Meera Nair',
    account_number_masked: '•••• 9012',
    ifsc: 'HDFC0001234',
    bank_name: null,
  },
  pending: null,
  history: [],
  can_request: true,
  ...over,
});

export const myBankAccountMock = (account: unknown): MockedResponse => ({
  request: { query: MY_BANK_ACCOUNT },
  result: { data: { myBankAccount: account } },
  ...forever,
});
