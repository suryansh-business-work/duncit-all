import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { format, startOfMonth, subMonths } from 'date-fns';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import { resetTableControls, tableControls } from './mocks/table';

const download = vi.hoisted(() => vi.fn());
vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/utils')>()),
  downloadBase64File: download,
}));

import ReportTab from '../../src/pages/finance/gst-tax-page/ReportTab';
import { TAX_REPORT, TAX_REPORT_FILE, type TaxReportRow } from '../../src/pages/finance/gst-tax-page/taxQueries';
import { fmt } from '../../src/pages/finance/payment-logs-page/helpers';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const lastMonth = format(startOfMonth(subMonths(new Date(), 1)), 'yyyy-MM');

const row = (over: Partial<TaxReportRow> = {}): TaxReportRow & { __typename: string } => ({
  __typename: 'TaxDeductionReportRow',
  release_id: 'REL-1',
  approved_at: '2026-11-10T10:00:00.000Z',
  kind: 'HOST_PAYMENT',
  beneficiary_name: 'Asha Rao',
  pod_title: 'Pottery evening',
  payee_pan: 'ABCDE1234F',
  payee_gstin: '09ABCDE1234F1Z5',
  taxable_amount: 1000,
  tds_status: 'DEDUCTED',
  tds_amount: 1,
  tcs_status: 'OFF',
  tcs_amount: 0,
  net_paid: 999,
  ...over,
});

const reportMock = (rows: TaxReportRow[], month = lastMonth, total = 1000): MockedResponse => ({
  request: { query: TAX_REPORT, variables: { month } },
  result: {
    data: {
      taxDeductionReport: { __typename: 'TaxDeductionReport', month, rows, taxable_total: total, tds_total: 1, tcs_total: 0 },
    },
  },
});

const fileRequest = { query: TAX_REPORT_FILE, variables: { month: lastMonth } };

const downloadButton = () => screen.getByRole('button', { name: t('finance.taxDeductions.report.download') });

beforeEach(() => {
  download.mockReset();
  resetTableControls();
});

describe('the monthly tax report', () => {
  it('opens on last month with its totals, one row per payout and a dash for what is missing', async () => {
    const bare = row({ release_id: 'REL-2', beneficiary_name: 'Ravi', approved_at: '', payee_pan: '', payee_gstin: '' });
    renderWithProviders(<ReportTab />, { mocks: [reportMock([row(), bare])] });
    const totals = await screen.findByTestId('finance-tax-totals');
    expect(totals).toHaveTextContent(fmt(1000));
    const [first, second] = await screen.findAllByTestId('table-row');
    expect(within(first).getByTestId('cell-payee_pan')).toHaveTextContent('ABCDE1234F');
    expect(within(first).getByTestId('cell-payee_gstin')).toHaveTextContent('09ABCDE1234F1Z5');
    expect(within(first).getByTestId('cell-taxable_amount')).toHaveTextContent(fmt(1000));
    expect(within(second).getByTestId('cell-payee_pan')).toHaveTextContent('—');
    expect(within(second).getByTestId('cell-payee_gstin')).toHaveTextContent('—');
    expect(within(second).getByTestId('cell-approved_at')).toHaveTextContent('—');
  });

  it('finds a payout by its payee', async () => {
    tableControls.queries = [{ ...tableControls.queries[0], search: 'asha' }];
    renderWithProviders(<ReportTab />, { mocks: [reportMock([row(), row({ release_id: 'REL-2', beneficiary_name: 'Ravi' })])] });
    const rows = await screen.findAllByTestId('table-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Asha Rao');
  });

  it('reads the month that is picked, and keeps it when the picker is cleared', async () => {
    renderWithProviders(<ReportTab />, { mocks: [reportMock([row()]), reportMock([], '2026-03', 4200)] });
    await screen.findByTestId('finance-tax-totals');
    const picker = screen.getByLabelText(t('finance.taxDeductions.report.month'));
    fireEvent.change(picker, { target: { value: '2026-03-15T12:00:00.000Z' } });
    await waitFor(() => expect(screen.getByTestId('finance-tax-totals')).toHaveTextContent(fmt(4200)));
    fireEvent.change(picker, { target: { value: '' } });
    expect(screen.getByTestId('finance-tax-totals')).toHaveTextContent(fmt(4200));
  });

  it('says why the report did not load', async () => {
    const refused: MockedResponse = { request: { query: TAX_REPORT, variables: { month: lastMonth } }, result: { errors: [new GraphQLError('Finance only')] } };
    renderWithProviders(<ReportTab />, { mocks: [refused] });
    expect(await screen.findByRole('alert')).toHaveTextContent('Finance only');
    expect(screen.queryByTestId('finance-tax-totals')).not.toBeInTheDocument();
  });

  it('saves the file the server made for that month', async () => {
    const file: MockedResponse = {
      request: fileRequest,
      result: { data: { taxDeductionReportFile: { __typename: 'TaxDeductionReportFile', filename: 'tax.csv', mime: 'text/csv', content_base64: 'YSxi' } } },
    };
    renderWithProviders(<ReportTab />, { mocks: [reportMock([row()]), file] });
    await screen.findByTestId('finance-tax-totals');
    fireEvent.click(downloadButton());
    await waitFor(() => expect(download).toHaveBeenCalledWith('YSxi', 'tax.csv', 'text/csv'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows why a download failed, and saves nothing', async () => {
    const refused: MockedResponse = { request: fileRequest, result: { errors: [new GraphQLError('Export is locked')] } };
    renderWithProviders(<ReportTab />, { mocks: [reportMock([row()]), refused] });
    await screen.findByTestId('finance-tax-totals');
    fireEvent.click(downloadButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Export is locked');
    expect(download).not.toHaveBeenCalled();
  });
});
