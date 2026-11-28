import { gql } from '@apollo/client';
import type {
  HrPayrollEvent,
  HrPayrollLine,
  HrPayrollPayable,
  HrPayrollPayout,
  HrPayrollPayoutSummary,
  HrPayrollRun,
  HrPayrollStep,
  HrPayrollTotals,
} from '@duncit/gql-types';

/**
 * Finance › Payroll: the HR payroll runs Finance releases and pays. Every
 * operation is named `FinancePayroll…` so it never shares a name (and an
 * Apollo cache entry shape) with the HR console's own payroll operations.
 */

// Every shape keeps the optional `__typename`, which Apollo adds to each object it returns.
type Step = Pick<HrPayrollStep, '__typename' | 'by' | 'at' | 'note'>;

/** One row of the runs list. */
export type PayrollRunRow = Pick<HrPayrollRun, '__typename' | 'id' | 'month' | 'status' | 'scheduled_pay_date' | 'pay_on'> & {
  totals: Pick<HrPayrollTotals, '__typename' | 'employees' | 'net'>;
};

/** Everything the run page reads about one run. */
export type PayrollRunDetail = Pick<
  HrPayrollRun,
  '__typename' | 'id' | 'month' | 'status' | 'scheduled_pay_date' | 'pay_on' | 'approved_by_id' | 'revision'
> & {
  totals: Pick<HrPayrollTotals, '__typename' | 'employees' | 'held' | 'gross' | 'deductions' | 'net'>;
  approved?: Step | null;
  released?: Step | null;
  returned?: Step | null;
  payout_summary: Pick<HrPayrollPayoutSummary, '__typename' | 'paid' | 'processing' | 'failed' | 'waiting' | 'held'>;
  /** What releasing pays, as the server counts it — the client never works this out itself. */
  payable: Pick<HrPayrollPayable, '__typename' | 'count' | 'net' | 'held'>;
};

export type PayrollLinePayout = Pick<
  HrPayrollPayout,
  '__typename' | 'status' | 'attempt' | 'utr' | 'failure_reason' | 'razorpay_payout_id' | 'initiated_at' | 'completed_at'
>;

/** One salary of a run, as the lines table shows it. */
export type PayrollLineRow = Pick<
  HrPayrollLine,
  | '__typename'
  | 'id'
  | 'employee_name'
  | 'employee_code'
  | 'department'
  | 'net'
  | 'currency'
  | 'issues'
  | 'bank_last4'
  | 'bank_ifsc'
  | 'published'
> & {
  hold?: Step | null;
  payout?: PayrollLinePayout | null;
};

export type PayrollEventRow = Pick<HrPayrollEvent, '__typename' | 'id' | 'action' | 'actor' | 'note' | 'created_at'>;

export const FINANCE_PAYROLL_RUNS_TABLE = gql`
  query FinancePayrollRunsTable($query: TableQueryInput) {
    hrPayrollRunsTable(query: $query) {
      total
      rows {
        id
        month
        status
        scheduled_pay_date
        pay_on
        totals {
          employees
          net
        }
      }
    }
  }
`;

export const FINANCE_PAYROLL_RUN = gql`
  query FinancePayrollRun($id: ID!) {
    hrPayrollRun(id: $id) {
      id
      month
      status
      scheduled_pay_date
      pay_on
      approved_by_id
      revision
      totals {
        employees
        held
        gross
        deductions
        net
      }
      approved {
        by
        at
        note
      }
      released {
        by
        at
        note
      }
      returned {
        by
        at
        note
      }
      payout_summary {
        paid
        processing
        failed
        waiting
        held
      }
      payable {
        count
        net
        held
      }
    }
  }
`;

/** False means RazorpayX is not set up in the Tech portal: the server refuses every release and payout. */
export const FINANCE_PAYROLL_SETTINGS = gql`
  query FinancePayrollSettings {
    hrPayrollSettings {
      payouts_configured
    }
  }
`;

export const FINANCE_PAYROLL_LINES_TABLE = gql`
  query FinancePayrollLinesTable($run_id: ID!, $query: TableQueryInput) {
    hrPayrollLinesTable(run_id: $run_id, query: $query) {
      total
      rows {
        id
        employee_name
        employee_code
        department
        net
        currency
        issues
        bank_last4
        bank_ifsc
        published
        hold {
          by
          at
          note
        }
        payout {
          status
          attempt
          utr
          failure_reason
          razorpay_payout_id
          initiated_at
          completed_at
        }
      }
    }
  }
`;

export const FINANCE_PAYROLL_HISTORY = gql`
  query FinancePayrollHistory($id: ID!) {
    hrPayrollRunHistory(id: $id) {
      id
      action
      actor
      note
      created_at
    }
  }
`;

/** `expected_revision` is the revision of the run on screen: the server refuses (CONFLICT) a run that changed since. */
export const FINANCE_RELEASE_PAYROLL = gql`
  mutation FinanceReleasePayroll($id: ID!, $pay_on: String!, $note: String, $expected_revision: Int) {
    releaseHrPayrollRun(id: $id, pay_on: $pay_on, note: $note, expected_revision: $expected_revision) {
      id
      status
      pay_on
      revision
    }
  }
`;

export const FINANCE_RETURN_PAYROLL = gql`
  mutation FinanceReturnPayroll($id: ID!, $note: String!) {
    returnHrPayrollRun(id: $id, note: $note) {
      id
      status
      revision
    }
  }
`;

export const FINANCE_RETRY_PAYROLL_PAYOUT = gql`
  mutation FinanceRetryPayrollPayout($line_id: ID!) {
    retryHrPayrollPayout(line_id: $line_id) {
      id
      payout {
        status
        attempt
        utr
        failure_reason
        razorpay_payout_id
      }
    }
  }
`;

export const FINANCE_PAY_HELD_PAYROLL_LINE = gql`
  mutation FinancePayHeldPayrollLine($line_id: ID!, $note: String) {
    payHeldHrPayrollLine(line_id: $line_id, note: $note) {
      id
      hold {
        by
      }
      payout {
        status
      }
    }
  }
`;
