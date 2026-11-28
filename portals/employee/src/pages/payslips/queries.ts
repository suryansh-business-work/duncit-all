import { gql } from '@apollo/client';
import type {
  HrPayrollAdjustment,
  HrPayrollAmount,
  HrPayrollVariable,
  MyPayslip,
  QueryMyPayslipArgs,
  QueryMyPayslipPdfBase64Args,
} from '@duncit/gql-types';

/** Employee > My Payslips: one card per released month, newest first. The dashboard reads the first. */
export const MY_PAYSLIPS = gql`
  query MyPayslips {
    myPayslips {
      id
      month
      currency
      net
      status
      pay_on
    }
  }
`;

const AMOUNT_FIELDS = `
  label
  monthly_amount
  amount
`;

/** One payslip, every line of it. */
export const MY_PAYSLIP = gql`
  query MyPayslip($id: ID!) {
    myPayslip(id: $id) {
      id
      month
      currency
      days_in_month
      payable_days
      lop_days
      earnings {
        ${AMOUNT_FIELDS}
      }
      variable {
        target_id
        target_month
        label
        completion_percent
        amount
      }
      deductions {
        ${AMOUNT_FIELDS}
      }
      employer {
        ${AMOUNT_FIELDS}
      }
      adjustments {
        id
        label
        type
        amount
        note
      }
      gross
      deductions_total
      net
      employer_total
      status
      pay_on
      paid_at
      reference
      bank_last4
    }
  }
`;

export const MY_PAYSLIP_PDF = gql`
  query MyPayslipPdf($id: ID!) {
    myPayslipPdfBase64(id: $id)
  }
`;

export type PayslipSummary = Pick<MyPayslip, 'id' | 'month' | 'currency' | 'net' | 'status' | 'pay_on'>;
export type PayslipAmount = Pick<HrPayrollAmount, 'label' | 'monthly_amount' | 'amount'>;
export type PayslipVariable = Pick<HrPayrollVariable, 'target_id' | 'target_month' | 'label' | 'completion_percent' | 'amount'>;
export type PayslipAdjustment = Pick<HrPayrollAdjustment, 'id' | 'label' | 'type' | 'amount' | 'note'>;

export type PayslipDetail = Pick<
  MyPayslip,
  | 'id'
  | 'month'
  | 'currency'
  | 'days_in_month'
  | 'payable_days'
  | 'lop_days'
  | 'gross'
  | 'deductions_total'
  | 'net'
  | 'employer_total'
  | 'status'
  | 'pay_on'
  | 'paid_at'
  | 'reference'
  | 'bank_last4'
> & {
  earnings: PayslipAmount[];
  variable: PayslipVariable[];
  deductions: PayslipAmount[];
  employer: PayslipAmount[];
  adjustments: PayslipAdjustment[];
};

export type MyPayslipsData = { myPayslips: PayslipSummary[] };
export type MyPayslipData = { myPayslip: PayslipDetail };
export type MyPayslipVars = QueryMyPayslipArgs;
export type MyPayslipPdfData = { myPayslipPdfBase64: string };
export type MyPayslipPdfVars = QueryMyPayslipPdfBase64Args;
