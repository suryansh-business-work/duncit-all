import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationAddHrPayrollAdjustmentArgs,
  MutationApproveHrPayrollRunArgs,
  MutationCreateHrPayrollRunArgs,
  MutationDeleteHrPayrollRunArgs,
  MutationHoldHrPayrollLineArgs,
  MutationRecomputeHrPayrollRunArgs,
  MutationRemoveHrPayrollAdjustmentArgs,
  MutationReturnHrPayrollRunArgs,
  MutationUnholdHrPayrollLineArgs,
  MutationUpdateHrPayrollSettingsArgs,
} from '@duncit/gql-types';
import type { PayrollEventRow, PayrollLineDetail, PayrollRunDetail, PayrollSettingsRecord } from './types';

export type {
  PayrollAmountRow,
  PayrollEventRow,
  PayrollLineDetail,
  PayrollLineRow,
  PayrollPayable,
  PayrollRunDetail,
  PayrollRunRow,
  PayrollSettingsRecord,
} from './types';

/**
 * HR > Payroll: what the runs list, a run, its salaries and the settings ask
 * for — each selection only the fields its screen shows. Amounts are rupees.
 * Typed documents, so every hook infers its data and variables.
 */
const STEP = 'by at note';

const RUN_ROW_SELECTION = `
  id
  month
  status
  scheduled_pay_date
  source
  totals { employees held net }
`;

const RUN_DETAIL_SELECTION = `
  id
  month
  status
  scheduled_pay_date
  pay_on
  source
  totals { employees held gross deductions net employer }
  computed_at
  computed_by
  approved { ${STEP} }
  released { ${STEP} }
  returned { ${STEP} }
  needs_recompute
  payout_summary { paid processing failed waiting held }
  payable { count net held }
  revision
`;

/** The salary table's columns; the drawer's selection adds the breakdown on top. */
const LINE_ROW_SELECTION = `
  id
  employee_name
  employee_code
  department
  currency
  payable_days
  lop_days
  gross
  deductions_total
  net
  issues
  hold { ${STEP} }
  payout { status utr failure_reason }
`;

const AMOUNT = 'label monthly_amount amount';

const LINE_DETAIL_SELECTION = `
  ${LINE_ROW_SELECTION}
  job_title
  days_in_month
  earnings { ${AMOUNT} }
  variable { target_id target_month label base_amount completion_percent amount }
  deductions { ${AMOUNT} }
  employer { ${AMOUNT} }
  employer_total
  adjustments { id label type amount note by at }
`;

const SETTINGS_SELECTION = `
  scheduler_enabled
  pay_timing
  pay_day
  draft_lead_days
  payout_mode
  payouts_configured
  upcoming { month draft_date pay_date }
`;

type Id = { id: string };
type LineId = { line_id: string };

/** Read through useApolloTableFetch, which maps the grid's query state itself. */
export const HR_PAYROLL_RUNS_TABLE = gql`
  query HrPayrollRunsTable($query: TableQueryInput) {
    hrPayrollRunsTable(query: $query) {
      total
      page
      page_size
      rows { ${RUN_ROW_SELECTION} }
    }
  }
`;

export const HR_PAYROLL_LINES_TABLE = gql`
  query HrPayrollLinesTable($run_id: ID!, $query: TableQueryInput) {
    hrPayrollLinesTable(run_id: $run_id, query: $query) {
      total
      page
      page_size
      rows { ${LINE_ROW_SELECTION} }
    }
  }
`;

export const HR_PAYROLL_RUN: TypedDocumentNode<{ hrPayrollRun: PayrollRunDetail }, Id> = gql`
  query HrPayrollRun($id: ID!) {
    hrPayrollRun(id: $id) { ${RUN_DETAIL_SELECTION} }
  }
`;

export const HR_PAYROLL_LINE: TypedDocumentNode<{ hrPayrollLine: PayrollLineDetail }, Id> = gql`
  query HrPayrollLine($id: ID!) {
    hrPayrollLine(id: $id) { ${LINE_DETAIL_SELECTION} }
  }
`;

export const HR_PAYROLL_RUN_HISTORY: TypedDocumentNode<{ hrPayrollRunHistory: PayrollEventRow[] }, Id> = gql`
  query HrPayrollRunHistory($id: ID!) {
    hrPayrollRunHistory(id: $id) { id action actor line_id note created_at }
  }
`;

export const HR_PAYROLL_SETTINGS: TypedDocumentNode<{ hrPayrollSettings: PayrollSettingsRecord }, Record<string, never>> = gql`
  query HrPayrollSettings {
    hrPayrollSettings { ${SETTINGS_SELECTION} }
  }
`;

export const HR_PAYSLIP_PDF: TypedDocumentNode<{ hrPayslipPdfBase64: string }, LineId> = gql`
  query HrPayslipPdfBase64($line_id: ID!) {
    hrPayslipPdfBase64(line_id: $line_id)
  }
`;

export const CREATE_HR_PAYROLL_RUN: TypedDocumentNode<{ createHrPayrollRun: { id: string } }, MutationCreateHrPayrollRunArgs> = gql`
  mutation CreateHrPayrollRun($month: String!) {
    createHrPayrollRun(month: $month) { id }
  }
`;

export const RECOMPUTE_HR_PAYROLL_RUN: TypedDocumentNode<{ recomputeHrPayrollRun: PayrollRunDetail }, MutationRecomputeHrPayrollRunArgs> = gql`
  mutation RecomputeHrPayrollRun($id: ID!, $expected_revision: Int!) {
    recomputeHrPayrollRun(id: $id, expected_revision: $expected_revision) { ${RUN_DETAIL_SELECTION} }
  }
`;

export const APPROVE_HR_PAYROLL_RUN: TypedDocumentNode<{ approveHrPayrollRun: PayrollRunDetail }, MutationApproveHrPayrollRunArgs> = gql`
  mutation ApproveHrPayrollRun($id: ID!, $expected_revision: Int!, $note: String) {
    approveHrPayrollRun(id: $id, expected_revision: $expected_revision, note: $note) { ${RUN_DETAIL_SELECTION} }
  }
`;

export const RETURN_HR_PAYROLL_RUN: TypedDocumentNode<{ returnHrPayrollRun: PayrollRunDetail }, MutationReturnHrPayrollRunArgs> = gql`
  mutation ReturnHrPayrollRun($id: ID!, $note: String!) {
    returnHrPayrollRun(id: $id, note: $note) { ${RUN_DETAIL_SELECTION} }
  }
`;

export const DELETE_HR_PAYROLL_RUN: TypedDocumentNode<{ deleteHrPayrollRun: boolean }, MutationDeleteHrPayrollRunArgs> = gql`
  mutation DeleteHrPayrollRun($id: ID!) {
    deleteHrPayrollRun(id: $id)
  }
`;

export const ADD_HR_PAYROLL_ADJUSTMENT: TypedDocumentNode<{ addHrPayrollAdjustment: PayrollLineDetail }, MutationAddHrPayrollAdjustmentArgs> = gql`
  mutation AddHrPayrollAdjustment($line_id: ID!, $input: HrPayrollAdjustmentInput!) {
    addHrPayrollAdjustment(line_id: $line_id, input: $input) { ${LINE_DETAIL_SELECTION} }
  }
`;

export const REMOVE_HR_PAYROLL_ADJUSTMENT: TypedDocumentNode<{ removeHrPayrollAdjustment: PayrollLineDetail }, MutationRemoveHrPayrollAdjustmentArgs> = gql`
  mutation RemoveHrPayrollAdjustment($line_id: ID!, $adjustment_id: ID!) {
    removeHrPayrollAdjustment(line_id: $line_id, adjustment_id: $adjustment_id) { ${LINE_DETAIL_SELECTION} }
  }
`;

export const HOLD_HR_PAYROLL_LINE: TypedDocumentNode<{ holdHrPayrollLine: PayrollLineDetail }, MutationHoldHrPayrollLineArgs> = gql`
  mutation HoldHrPayrollLine($line_id: ID!, $reason: String!) {
    holdHrPayrollLine(line_id: $line_id, reason: $reason) { ${LINE_DETAIL_SELECTION} }
  }
`;

export const UNHOLD_HR_PAYROLL_LINE: TypedDocumentNode<{ unholdHrPayrollLine: PayrollLineDetail }, MutationUnholdHrPayrollLineArgs> = gql`
  mutation UnholdHrPayrollLine($line_id: ID!) {
    unholdHrPayrollLine(line_id: $line_id) { ${LINE_DETAIL_SELECTION} }
  }
`;

export const UPDATE_HR_PAYROLL_SETTINGS: TypedDocumentNode<{ updateHrPayrollSettings: PayrollSettingsRecord }, MutationUpdateHrPayrollSettingsArgs> = gql`
  mutation UpdateHrPayrollSettings($input: HrPayrollSettingsInput!) {
    updateHrPayrollSettings(input: $input) { ${SETTINGS_SELECTION} }
  }
`;
