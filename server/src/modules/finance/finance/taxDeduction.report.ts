import { GraphQLError } from 'graphql';
import { csvCell } from '@modules/finance/wallet/walletStatement.csv';
import { appDate } from '@utils/app-time';
import { toPaise } from '@utils/money';
import { PaymentReleaseModel, type IPaymentRelease } from './paymentRelease.model';
import { releasePayout } from './payoutStatement';
import type { IReleaseTax } from './taxDeduction.model';
import { monthRange } from './taxDeduction.math';

/**
 * What was withheld in one Indian calendar month, payout by payout: the figures
 * behind the TDS challan and statement and the GSTR-8 return. Read from what was
 * recorded at approval; nothing is worked out again here.
 */
async function releasesOf(month: string): Promise<IPaymentRelease[]> {
  const range = monthRange(month);
  if (!range) {
    throw new GraphQLError('Choose a month as YYYY-MM', { extensions: { code: 'BAD_USER_INPUT', field: 'month' } });
  }
  return PaymentReleaseModel.find({
    status: 'APPROVED',
    reviewed_at: { $gte: range.from, $lt: range.to },
    tax: { $ne: null },
  })
    .sort({ reviewed_at: 1, release_id: 1 })
    .lean<IPaymentRelease[]>();
}

function rowOf(release: IPaymentRelease, tax: IReleaseTax) {
  return {
    release_id: release.release_id,
    approved_at: release.reviewed_at?.toISOString() ?? '',
    kind: release.kind,
    beneficiary_name: release.beneficiary_name,
    pod_title: release.pod_title,
    payee_pan: tax.payee_pan,
    payee_gstin: tax.payee_gstin,
    gross_amount: tax.gross_amount,
    gst_excluded_amount: tax.gst_excluded_amount,
    taxable_amount: tax.taxable_amount,
    tds_status: tax.tds_status,
    tds_rate_pct: tax.tds_rate_pct,
    tds_amount: tax.tds_amount,
    tcs_status: tax.tcs_status,
    tcs_rate_pct: tax.tcs_rate_pct,
    tcs_amount: tax.tcs_amount,
    net_paid: releasePayout(release),
  };
}

export type TaxReportRow = ReturnType<typeof rowOf>;

const rowsOf = async (month: string): Promise<TaxReportRow[]> =>
  (await releasesOf(month)).flatMap((release) => (release.tax ? [rowOf(release, release.tax)] : []));

const total = (rows: TaxReportRow[], key: 'gross_amount' | 'taxable_amount' | 'tds_amount' | 'tcs_amount') =>
  rows.reduce((sum, row) => sum + toPaise(row[key]), 0) / 100;

/** The screen never shows a whole PAN; the downloaded file does, for the return. */
const maskedPan = (pan: string) => (pan ? `XXXXX${pan.slice(5, 9)}X` : '');

export async function taxDeductionReport(month: string) {
  const rows = await rowsOf(month);
  return {
    month,
    rows: rows.map((row) => ({ ...row, payee_pan: maskedPan(row.payee_pan) })),
    gross_total: total(rows, 'gross_amount'),
    taxable_total: total(rows, 'taxable_amount'),
    tds_total: total(rows, 'tds_amount'),
    tcs_total: total(rows, 'tcs_amount'),
  };
}

const COLUMNS: [string, (row: TaxReportRow) => string | number][] = [
  ['Release', (r) => r.release_id],
  ['Approved on', (r) => (r.approved_at ? appDate(new Date(r.approved_at)) : '')],
  ['Payout', (r) => r.kind],
  ['Payee', (r) => r.beneficiary_name],
  ['Pod', (r) => r.pod_title],
  ['PAN', (r) => r.payee_pan],
  ['GSTIN', (r) => r.payee_gstin],
  ['Gross', (r) => r.gross_amount],
  ['Payee GST excluded', (r) => r.gst_excluded_amount],
  ['Taxable', (r) => r.taxable_amount],
  ['TDS status', (r) => r.tds_status],
  ['TDS rate %', (r) => r.tds_rate_pct],
  ['TDS', (r) => r.tds_amount],
  ['TCS status', (r) => r.tcs_status],
  ['TCS rate %', (r) => r.tcs_rate_pct],
  ['TCS', (r) => r.tcs_amount],
  ['Net paid', (r) => r.net_paid],
];

export async function taxDeductionReportFile(month: string) {
  const rows = await rowsOf(month);
  const records = [COLUMNS.map(([head]) => head), ...rows.map((row) => COLUMNS.map(([, cell]) => cell(row)))];
  // The byte-order mark makes Excel read the file as UTF-8.
  const csv = `\uFEFF${records.map((record) => record.map(csvCell).join(',')).join('\r\n')}\r\n`;
  return {
    filename: `tds-tcs-${month}.csv`,
    mime: 'text/csv;charset=utf-8',
    content_base64: Buffer.from(csv, 'utf8').toString('base64'),
  };
}
