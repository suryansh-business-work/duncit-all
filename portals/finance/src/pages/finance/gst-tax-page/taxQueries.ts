import { gql } from '@apollo/client';
import type {
  TaxDeductionReport,
  TaxDeductionReportFile,
  TaxDeductionReportRow,
  TaxDeductionSettings,
  TaxDeductionSettingsInput,
} from '@duncit/gql-types';

const TAX_SETTINGS_FIELDS = gql`
  fragment TaxDeductionSettingsFields on TaxDeductionSettings {
    tds_enabled
    tds_rate_pct
    tds_no_pan_rate_pct
    tds_threshold
    tds_catch_up
    tds_payout_kinds
    tcs_enabled
    tcs_rate_pct
    tcs_payout_kinds
    host_base
    ca_confirmation
    has_tan
    has_gstin
  }
`;

export const TAX_SETTINGS = gql`
  query TaxDeductionSettings {
    taxDeductionSettings {
      ...TaxDeductionSettingsFields
    }
  }
  ${TAX_SETTINGS_FIELDS}
`;

export const UPDATE_TAX_SETTINGS = gql`
  mutation UpdateTaxDeductionSettings($input: TaxDeductionSettingsInput!) {
    updateTaxDeductionSettings(input: $input) {
      ...TaxDeductionSettingsFields
    }
  }
  ${TAX_SETTINGS_FIELDS}
`;

export const TAX_REPORT = gql`
  query TaxDeductionReport($month: String!) {
    taxDeductionReport(month: $month) {
      month
      rows {
        release_id
        approved_at
        kind
        beneficiary_name
        pod_title
        payee_pan
        payee_gstin
        taxable_amount
        tds_status
        tds_amount
        tcs_status
        tcs_amount
        net_paid
      }
      taxable_total
      tds_total
      tcs_total
    }
  }
`;

export const TAX_REPORT_FILE = gql`
  query TaxDeductionReportFile($month: String!) {
    taxDeductionReportFile(month: $month) {
      filename
      mime
      content_base64
    }
  }
`;

export type TaxSettingsRow = Omit<TaxDeductionSettings, '__typename'>;
export type TaxSettingsData = { taxDeductionSettings: TaxSettingsRow };
export type UpdateTaxSettingsData = { updateTaxDeductionSettings: TaxSettingsRow };
export type UpdateTaxSettingsVars = { input: TaxDeductionSettingsInput };
export type TaxReportRow = Omit<TaxDeductionReportRow, '__typename' | 'gross_amount' | 'gst_excluded_amount' | 'tds_rate_pct' | 'tcs_rate_pct'>;
export type TaxReportData = {
  taxDeductionReport: Pick<TaxDeductionReport, 'month' | 'taxable_total' | 'tds_total' | 'tcs_total'> & { rows: TaxReportRow[] };
};
export type TaxReportFileData = { taxDeductionReportFile: Omit<TaxDeductionReportFile, '__typename'> };
export type TaxReportVars = { month: string };
