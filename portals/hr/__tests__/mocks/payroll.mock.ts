/**
 * HR payroll for the page specs: typed factories carrying `__typename` (so
 * MockedProvider's cache behaves like production) and the Apollo responses the
 * run page, its history and a salary's drawer ask for.
 */
import type { MockedResponse } from '@apollo/client/testing';
import {
  ADD_HR_PAYROLL_ADJUSTMENT,
  APPROVE_HR_PAYROLL_RUN,
  CREATE_HR_PAYROLL_RUN,
  DELETE_HR_PAYROLL_RUN,
  HOLD_HR_PAYROLL_LINE,
  HR_PAYROLL_LINE,
  HR_PAYROLL_LINES_TABLE,
  HR_PAYROLL_RUN,
  HR_PAYROLL_RUN_HISTORY,
  HR_PAYROLL_RUNS_TABLE,
  HR_PAYROLL_SETTINGS,
  HR_PAYSLIP_PDF,
  RECOMPUTE_HR_PAYROLL_RUN,
  REMOVE_HR_PAYROLL_ADJUSTMENT,
  RETURN_HR_PAYROLL_RUN,
  UNHOLD_HR_PAYROLL_LINE,
  UPDATE_HR_PAYROLL_SETTINGS,
  type PayrollLineDetail,
  type PayrollRunDetail,
  type PayrollSettingsRecord,
} from '../../src/pages/payroll/queries';
import { STUB_PAGE_VARIABLES } from './table-stub';

const forever = { maxUsageCount: Number.POSITIVE_INFINITY };

/** The runs list's first page as the table stub asks for it. */
export const payrollRunsTableMock = (runs: PayrollRunDetail[]): MockedResponse => ({
  request: { query: HR_PAYROLL_RUNS_TABLE, variables: STUB_PAGE_VARIABLES },
  result: { data: { hrPayrollRunsTable: { __typename: 'HrPayrollRunTablePage', total: runs.length, page: 1, page_size: 100, rows: runs } } },
  ...forever,
});

/** A run's salaries as the table stub asks for them; `served` counts how often the grid asked. */
export const payrollLinesTableMock = (runId: string, lines: PayrollLineDetail[], served?: () => void): MockedResponse => ({
  request: { query: HR_PAYROLL_LINES_TABLE, variables: { ...STUB_PAGE_VARIABLES, run_id: runId } },
  result: () => {
    served?.();
    return { data: { hrPayrollLinesTable: { __typename: 'HrPayrollLineTablePage', total: lines.length, page: 1, page_size: 100, rows: lines } } };
  },
  ...forever,
});

export const createRunMock = (month: string, result: () => unknown): MockedResponse => ({
  request: { query: CREATE_HR_PAYROLL_RUN, variables: { month } },
  result,
});

export const deleteRunMock = (id: string, result: () => unknown): MockedResponse => ({
  request: { query: DELETE_HR_PAYROLL_RUN, variables: { id } },
  result,
});

export const addAdjustmentMock = (
  variables: { line_id: string; input: { label: string; type: 'EARNING' | 'DEDUCTION'; amount: number; note: string | null } },
  result: () => unknown
): MockedResponse => ({
  request: { query: ADD_HR_PAYROLL_ADJUSTMENT, variables },
  result,
});

export const unholdLineMock = (lineId: string, result: () => unknown): MockedResponse => ({
  request: { query: UNHOLD_HR_PAYROLL_LINE, variables: { line_id: lineId } },
  result,
});

export const payrollSettingsRecord = (over: Partial<PayrollSettingsRecord> = {}): PayrollSettingsRecord =>
  ({
    __typename: 'HrPayrollSettings',
    scheduler_enabled: false,
    pay_timing: 'SAME_MONTH',
    pay_day: 28,
    draft_lead_days: 3,
    payout_mode: 'NEFT',
    payouts_configured: true,
    upcoming: { __typename: 'HrPayrollUpcoming', month: '2026-12', draft_date: '2026-12-25', pay_date: '2026-12-28' },
    ...over,
  }) as PayrollSettingsRecord;

export const payrollSettingsMock = (settings: PayrollSettingsRecord = payrollSettingsRecord()): MockedResponse => ({
  request: { query: HR_PAYROLL_SETTINGS },
  result: { data: { hrPayrollSettings: settings } },
  ...forever,
});

export const updatePayrollSettingsMock = (input: Record<string, unknown>, result: () => unknown): MockedResponse => ({
  request: { query: UPDATE_HR_PAYROLL_SETTINGS, variables: { input } },
  result,
});

export const payrollStep = (over: { by?: string; at?: string | null; note?: string | null } = {}) => ({
  __typename: 'HrPayrollStep',
  by: 'Asha Iyer',
  at: '2026-11-25T10:00:00.000Z',
  note: null,
  ...over,
});

export function payrollRunRecord(over: Partial<PayrollRunDetail> = {}): PayrollRunDetail {
  return {
    __typename: 'HrPayrollRun',
    id: 'run1',
    month: '2026-11',
    status: 'DRAFT',
    scheduled_pay_date: '2026-12-01',
    pay_on: null,
    source: 'MANUAL',
    totals: { __typename: 'HrPayrollTotals', employees: 12, held: 1, gross: 600000, deductions: 50000, net: 550000, employer: 30000 },
    computed_at: '2026-11-25T09:00:00.000Z',
    computed_by: 'Asha Iyer',
    approved: null,
    released: null,
    returned: null,
    needs_recompute: false,
    payout_summary: { __typename: 'HrPayrollPayoutSummary', paid: 0, processing: 0, failed: 0, waiting: 0, held: 0 },
    payable: { __typename: 'HrPayrollPayable', count: 10, net: 495000, held: 1 },
    revision: 7,
    ...over,
  } as PayrollRunDetail;
}

const amount = (label: string, value: number, monthly = value) => ({ __typename: 'HrPayrollAmount', label, monthly_amount: monthly, amount: value });

export function payrollLineRecord(over: Partial<PayrollLineDetail> = {}): PayrollLineDetail {
  return {
    __typename: 'HrPayrollLine',
    id: 'line1',
    employee_name: 'Meera Nair',
    employee_code: 'EMP-0001',
    department: 'Growth',
    currency: 'INR',
    payable_days: 28,
    lop_days: 2,
    gross: 52000,
    deductions_total: 2400,
    net: 49600,
    issues: ['PENDING_LEAVE'],
    hold: null,
    payout: null,
    job_title: 'Community Manager',
    days_in_month: 30,
    earnings: [amount('Basic', 37333.33, 40000)],
    variable: [{ __typename: 'HrPayrollVariable', target_id: 't1', target_month: '2026-10', label: 'Growth bonus', base_amount: 15000, completion_percent: 80, amount: 12000 }],
    deductions: [amount('Provident fund', 2400)],
    employer: [amount('Employer PF', 2400)],
    employer_total: 2400,
    adjustments: [{ __typename: 'HrPayrollAdjustment', id: 'adj1', label: 'Festival bonus', type: 'EARNING', amount: 2666.67, note: null, by: 'Asha Iyer', at: '2026-11-25T11:00:00.000Z' }],
    ...over,
  } as PayrollLineDetail;
}

export const payrollRunMock = (run: PayrollRunDetail): MockedResponse => ({
  request: { query: HR_PAYROLL_RUN, variables: { id: run.id } },
  result: { data: { hrPayrollRun: run } },
  ...forever,
});

const HISTORY = [
  // An action this build has no label for yet (the API types it as a plain string).
  { __typename: 'HrPayrollEvent', id: 'ev3', action: 'NOTE_ADDED', actor: 'Ravi Menon', line_id: null, note: null, created_at: null },
  { __typename: 'HrPayrollEvent', id: 'ev2', action: 'RETURNED', actor: 'Ravi Menon', line_id: null, note: 'Recheck the October bonus', created_at: '2026-11-26T10:00:00.000Z' },
  { __typename: 'HrPayrollEvent', id: 'ev1', action: 'CREATED', actor: 'Asha Iyer', line_id: null, note: null, created_at: '2026-11-25T09:00:00.000Z' },
];

export const payrollHistoryMock = (runId: string, events: readonly object[] = HISTORY): MockedResponse => ({
  request: { query: HR_PAYROLL_RUN_HISTORY, variables: { id: runId } },
  result: { data: { hrPayrollRunHistory: events } },
  ...forever,
});

export const payrollLineMock = (line: PayrollLineDetail): MockedResponse => ({
  request: { query: HR_PAYROLL_LINE, variables: { id: line.id } },
  result: { data: { hrPayrollLine: line } },
  ...forever,
});

/** `result` is a spy, so a spec can tell the server was asked with exactly these variables. */
export const approveRunMock = (variables: { id: string; expected_revision: number; note: string | null }, result: () => unknown): MockedResponse => ({
  request: { query: APPROVE_HR_PAYROLL_RUN, variables },
  result,
});

export const recomputeRunMock = (variables: { id: string; expected_revision: number }, result: () => unknown): MockedResponse => ({
  request: { query: RECOMPUTE_HR_PAYROLL_RUN, variables },
  result,
});

export const returnRunMock = (variables: { id: string; note: string }, result: () => unknown): MockedResponse => ({
  request: { query: RETURN_HR_PAYROLL_RUN, variables },
  result,
});

export const holdLineMock = (variables: { line_id: string; reason: string }, result: () => unknown): MockedResponse => ({
  request: { query: HOLD_HR_PAYROLL_LINE, variables },
  result,
});

export const removeAdjustmentMock = (variables: { line_id: string; adjustment_id: string }, result: () => unknown): MockedResponse => ({
  request: { query: REMOVE_HR_PAYROLL_ADJUSTMENT, variables },
  result,
});

export const payslipMock = (lineId: string, base64: string): MockedResponse => ({
  request: { query: HR_PAYSLIP_PDF, variables: { line_id: lineId } },
  result: { data: { hrPayslipPdfBase64: base64 } },
});
