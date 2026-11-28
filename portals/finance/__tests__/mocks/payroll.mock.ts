import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import {
  FINANCE_PAY_HELD_PAYROLL_LINE,
  FINANCE_PAYROLL_HISTORY,
  FINANCE_PAYROLL_RUN,
  FINANCE_PAYROLL_SETTINGS,
  FINANCE_RELEASE_PAYROLL,
  FINANCE_RETRY_PAYROLL_PAYOUT,
  FINANCE_RETURN_PAYROLL,
  type PayrollEventRow,
  type PayrollLinePayout,
  type PayrollLineRow,
  type PayrollRunDetail,
  type PayrollRunRow,
} from '../../src/pages/finance/payroll-page/queries';

/**
 * Finance › Payroll mocks. The runs list and the salaries table are fed through
 * the stubbed `@duncit/table` (`tableControls.rowsByKey`), so their rows are
 * plain factories; the run (with the server's payable figures), the settings,
 * the history and every decision go through Apollo and carry `__typename`.
 */
export const RUN_ID = 'run-2026-11';
/** The HR account that approved the run — the one person who may not release it. */
export const APPROVER_ID = 'user-hr-asha';

const step = (by: string, at: string, note: string | null) => ({ __typename: 'HrPayrollStep' as const, by, at, note });

export const makeRun = (over: Partial<PayrollRunDetail> = {}): PayrollRunDetail & { __typename: 'HrPayrollRun' } => ({
  __typename: 'HrPayrollRun',
  id: RUN_ID,
  month: '2026-11',
  status: 'APPROVED',
  scheduled_pay_date: '2026-11-30',
  pay_on: null,
  approved_by_id: APPROVER_ID,
  revision: 4,
  totals: { __typename: 'HrPayrollTotals', employees: 3, held: 1, gross: 300000, deductions: 30000, net: 270000 },
  approved: step('Asha Rao', '2026-11-25T06:30:00.000Z', 'All targets reviewed'),
  released: null,
  returned: null,
  payout_summary: { __typename: 'HrPayrollPayoutSummary', paid: 0, processing: 0, failed: 0, waiting: 0, held: 1 },
  // Two salaries paid on release, one held — the server's count.
  payable: { __typename: 'HrPayrollPayable', count: 2, net: 180000, held: 1 },
  ...over,
});

/** Released by Finance for the 30th; Razorpay has paid one salary and refused one. */
export const makeReleasedRun = (over: Partial<PayrollRunDetail> = {}) =>
  makeRun({
    status: 'RELEASED',
    pay_on: '2026-11-30',
    revision: 5,
    released: step('Ravi Menon', '2026-11-26T09:00:00.000Z', null),
    returned: step('Ravi Menon', '2026-11-24T09:00:00.000Z', 'Fix Meera’s bonus'),
    payout_summary: { __typename: 'HrPayrollPayoutSummary', paid: 1, processing: 2, failed: 1, waiting: 0, held: 1 },
    ...over,
  });

export const makeRunRow = (over: Partial<PayrollRunRow> = {}): PayrollRunRow & { __typename: 'HrPayrollRun' } => ({
  __typename: 'HrPayrollRun',
  id: RUN_ID,
  month: '2026-11',
  status: 'APPROVED',
  scheduled_pay_date: '2026-11-30',
  pay_on: null,
  totals: { __typename: 'HrPayrollTotals', employees: 3, net: 270000 },
  ...over,
});

export const makePayout = (over: Partial<PayrollLinePayout> = {}) => ({
  __typename: 'HrPayrollPayout' as const,
  status: 'PROCESSING' as const,
  attempt: 1,
  utr: null,
  failure_reason: null,
  razorpay_payout_id: null,
  initiated_at: '2026-11-30T04:00:00.000Z',
  completed_at: null,
  ...over,
});

export const makeLine = (over: Partial<PayrollLineRow> = {}): PayrollLineRow & { __typename: 'HrPayrollLine' } => ({
  __typename: 'HrPayrollLine',
  id: 'line-1',
  employee_name: 'Meera Nair',
  employee_code: 'EMP001',
  department: 'Operations',
  net: 90000,
  currency: 'INR',
  issues: [],
  bank_last4: '9012',
  bank_ifsc: 'HDFC0001234',
  published: true,
  hold: null,
  payout: null,
  ...over,
});

export const heldStep = (reason: string) => step('Asha Rao', '2026-11-24T08:00:00.000Z', reason);

export const runMock = (run: PayrollRunDetail | null = makeRun(), extra: Partial<MockedResponse> = {}): MockedResponse => ({
  request: { query: FINANCE_PAYROLL_RUN, variables: { id: RUN_ID } },
  result: { data: { hrPayrollRun: run } },
  maxUsageCount: 20,
  ...extra,
});

export const runErrorMock = (): MockedResponse => ({
  request: { query: FINANCE_PAYROLL_RUN, variables: { id: RUN_ID } },
  error: new Error('Payroll run not found'),
});

export const settingsMock = (payoutsConfigured = true): MockedResponse => ({
  request: { query: FINANCE_PAYROLL_SETTINGS },
  result: { data: { hrPayrollSettings: { __typename: 'HrPayrollSettings', payouts_configured: payoutsConfigured } } },
  maxUsageCount: 20,
});

export const makeEvent = (over: Partial<PayrollEventRow> = {}) => ({
  __typename: 'HrPayrollEvent' as const,
  id: 'ev-1',
  action: 'APPROVED',
  actor: 'Asha Rao',
  note: null,
  created_at: '2026-11-25T06:30:00.000Z',
  ...over,
});

export const historyMock = (events: ReturnType<typeof makeEvent>[] = [makeEvent()]): MockedResponse => ({
  request: { query: FINANCE_PAYROLL_HISTORY, variables: { id: RUN_ID } },
  result: { data: { hrPayrollRunHistory: events } },
  maxUsageCount: 20,
});

export const historyErrorMock = (): MockedResponse => ({
  request: { query: FINANCE_PAYROLL_HISTORY, variables: { id: RUN_ID } },
  error: new Error('History unavailable'),
  maxUsageCount: 20,
});

type Sent = Array<Record<string, unknown>>;

export const STALE_MESSAGE = 'This payroll changed after you opened it. Reload it and check the figures again.';

/** One release the server refuses because the run's revision moved on (the error code it really sends). */
export const releaseConflictMock = (sent?: Sent): MockedResponse => ({
  request: { query: FINANCE_RELEASE_PAYROLL, variables: () => true },
  result: (variables: Record<string, unknown>) => {
    sent?.push(variables);
    return { errors: [new GraphQLError(STALE_MESSAGE, { extensions: { code: 'CONFLICT' } })] };
  },
  maxUsageCount: 1,
});

/** A mutation that records every input it receives and answers `data`, or refuses with `fail`. */
const recording = (query: MockedResponse['request']['query'], data: unknown, over: { sent?: Sent; fail?: string }): MockedResponse => ({
  request: { query, variables: () => true },
  ...(over.fail
    ? { error: new Error(over.fail) }
    : {
        result: (variables: Record<string, unknown>) => {
          over.sent?.push(variables);
          return { data };
        },
      }),
  maxUsageCount: 20,
});

export const releaseMock = (over: { sent?: Sent; fail?: string } = {}) =>
  recording(
    FINANCE_RELEASE_PAYROLL,
    { releaseHrPayrollRun: { __typename: 'HrPayrollRun', id: RUN_ID, status: 'RELEASED', pay_on: '2026-11-30', revision: 5 } },
    over,
  );

export const returnMock = (over: { sent?: Sent; fail?: string } = {}) =>
  recording(FINANCE_RETURN_PAYROLL, { returnHrPayrollRun: { __typename: 'HrPayrollRun', id: RUN_ID, status: 'DRAFT', revision: 5 } }, over);

export const retryMock = (over: { sent?: Sent; fail?: string } = {}) =>
  recording(
    FINANCE_RETRY_PAYROLL_PAYOUT,
    {
      retryHrPayrollPayout: {
        __typename: 'HrPayrollLine',
        id: 'line-failed',
        payout: { __typename: 'HrPayrollPayout', status: 'PROCESSING', attempt: 2, utr: null, failure_reason: null, razorpay_payout_id: null },
      },
    },
    over,
  );

export const payHeldMock = (over: { sent?: Sent; fail?: string } = {}) =>
  recording(
    FINANCE_PAY_HELD_PAYROLL_LINE,
    { payHeldHrPayrollLine: { __typename: 'HrPayrollLine', id: 'line-held', hold: null, payout: null } },
    over,
  );
