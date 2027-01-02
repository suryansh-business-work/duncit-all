import { GraphQLError } from 'graphql';
import {
  TAX_REPORT,
  TAX_REPORT_FILE,
  TAX_SETTINGS,
  UPDATE_TAX_SETTINGS,
  type TaxReportRow,
  type TaxSettingsRow,
} from '../../src/pages/finance/gst-tax-page/taxQueries';

const typed = <T extends object>(name: string, row: T) => ({ __typename: name, ...row });

export const makeTaxSettings = (over: Partial<TaxSettingsRow> = {}) =>
  typed('TaxDeductionSettings', {
    tds_enabled: false,
    tds_rate_pct: 0.1,
    tds_no_pan_rate_pct: 5,
    tds_threshold: 500_000,
    tds_catch_up: true,
    tds_payout_kinds: ['HOST_PAYMENT', 'VENUE_BILLING', 'ECOMM_PAYMENT'] as TaxSettingsRow['tds_payout_kinds'],
    tcs_enabled: false,
    tcs_rate_pct: 0.5,
    tcs_payout_kinds: ['HOST_PAYMENT', 'VENUE_BILLING', 'ECOMM_PAYMENT'] as TaxSettingsRow['tcs_payout_kinds'],
    host_base: 'HOST_SHARE' as TaxSettingsRow['host_base'],
    ca_confirmation: '',
    has_tan: true,
    has_gstin: true,
    ...over,
  });

export const taxSettingsMock = (over: Partial<TaxSettingsRow> = {}, fail?: string) => ({
  request: { query: TAX_SETTINGS },
  result: fail ? { errors: [new GraphQLError(fail)] } : { data: { taxDeductionSettings: makeTaxSettings(over) } },
  maxUsageCount: 5,
});

/** Answers any input, keeping what was sent so a test can assert it. */
export const updateTaxSettingsMock = (fail?: string) => {
  const sent: Record<string, unknown>[] = [];
  const mock = {
    request: { query: UPDATE_TAX_SETTINGS, variables: () => true },
    result: (variables: { input: Record<string, unknown> }) => {
      sent.push(variables.input);
      return fail
        ? { errors: [new GraphQLError(fail)] }
        : { data: { updateTaxDeductionSettings: makeTaxSettings() } };
    },
  };
  return { mock, sent };
};

export const taxRow = (over: Partial<TaxReportRow> = {}) =>
  typed('TaxDeductionReportRow', {
    release_id: 'rel_1',
    approved_at: '2026-12-10T10:00:00.000Z',
    kind: 'HOST_PAYMENT' as TaxReportRow['kind'],
    beneficiary_name: 'Asha Host',
    pod_title: 'Sunset Pod',
    payee_pan: 'XXXXX1234X',
    payee_gstin: '',
    taxable_amount: 1000,
    tds_status: 'DEDUCTED',
    tds_amount: 1,
    tcs_status: 'PAYEE_NOT_REGISTERED',
    tcs_amount: 0,
    net_paid: 999,
    ...over,
  });

export const taxReportMock = (rows: ReturnType<typeof taxRow>[], fail?: string) => ({
  request: { query: TAX_REPORT, variables: () => true },
  result: fail
    ? { errors: [new GraphQLError(fail)] }
    : {
        data: {
          taxDeductionReport: typed('TaxDeductionReport', {
            month: '2026-12',
            rows,
            taxable_total: 1000,
            tds_total: 1,
            tcs_total: 0,
          }),
        },
      },
  maxUsageCount: 5,
});

export const taxFileMock = (fail?: string) => ({
  request: { query: TAX_REPORT_FILE, variables: () => true },
  result: fail
    ? { errors: [new GraphQLError(fail)] }
    : {
        data: {
          taxDeductionReportFile: typed('TaxDeductionReportFile', {
            filename: 'tds-tcs-2026-12.csv',
            mime: 'text/csv;charset=utf-8',
            content_base64: 'YQ==',
          }),
        },
      },
});
