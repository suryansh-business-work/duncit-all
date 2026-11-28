import type {
  HrPayrollAdjustment,
  HrPayrollAmount,
  HrPayrollEvent,
  HrPayrollLine,
  HrPayrollPayout,
  HrPayrollPayable,
  HrPayrollPayoutSummary,
  HrPayrollRun,
  HrPayrollSettings,
  HrPayrollStep,
  HrPayrollTotals,
  HrPayrollUpcoming,
  HrPayrollVariable,
} from '@duncit/gql-types';

/** The generated payroll shapes, narrowed to what ./queries asks for. Amounts are rupees. */
type Step = Pick<HrPayrollStep, 'by' | 'at' | 'note'>;

export type PayrollRunRow = Pick<HrPayrollRun, 'id' | 'month' | 'status' | 'scheduled_pay_date' | 'source'> & {
  totals: Pick<HrPayrollTotals, 'employees' | 'held' | 'net'>;
};

/** What releasing an approved run would pay, worked out by the server. */
export type PayrollPayable = Pick<HrPayrollPayable, 'count' | 'net' | 'held'>;

export type PayrollRunDetail = Pick<
  HrPayrollRun,
  'id' | 'month' | 'status' | 'scheduled_pay_date' | 'pay_on' | 'source' | 'computed_at' | 'computed_by' | 'needs_recompute' | 'revision'
> & {
  totals: Omit<HrPayrollTotals, '__typename'>;
  approved?: Step | null;
  released?: Step | null;
  returned?: Step | null;
  payout_summary: Omit<HrPayrollPayoutSummary, '__typename'>;
  payable: PayrollPayable;
};

export type PayrollLineRow = Pick<
  HrPayrollLine,
  'id' | 'employee_name' | 'employee_code' | 'department' | 'currency' | 'payable_days' | 'lop_days' | 'gross' | 'deductions_total' | 'net' | 'issues'
> & {
  hold?: Step | null;
  payout?: Pick<HrPayrollPayout, 'status' | 'utr' | 'failure_reason'> | null;
};

export type PayrollAmountRow = Pick<HrPayrollAmount, 'label' | 'monthly_amount' | 'amount'>;

export type PayrollLineDetail = PayrollLineRow &
  Pick<HrPayrollLine, 'job_title' | 'days_in_month' | 'employer_total'> & {
    earnings: PayrollAmountRow[];
    variable: Omit<HrPayrollVariable, '__typename'>[];
    deductions: PayrollAmountRow[];
    employer: PayrollAmountRow[];
    adjustments: Omit<HrPayrollAdjustment, '__typename'>[];
  };

export type PayrollEventRow = Omit<HrPayrollEvent, '__typename'>;

export type PayrollSettingsRecord = Omit<HrPayrollSettings, '__typename' | 'updated_at' | 'upcoming'> & {
  upcoming?: Omit<HrPayrollUpcoming, '__typename'> | null;
};
