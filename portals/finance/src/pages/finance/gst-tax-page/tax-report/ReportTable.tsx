import { useMemo } from 'react';
import { DuncitTable, EM_DASH, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { fmt } from '../../payment-logs-page/helpers';
import type { TaxReportRow } from '../taxQueries';

const getRowId = (row: TaxReportRow) => row.release_id;
const searchOf = (row: TaxReportRow) =>
  `${row.release_id} ${row.beneficiary_name} ${row.pod_title} ${row.payee_gstin}`;

/** One row per payout approved in the month, as its tax was recorded. */
export default function ReportTable({ rows }: Readonly<{ rows: readonly TaxReportRow[] }>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<TaxReportRow>[]>(() => {
    const head = (key: string) => t(`finance.taxDeductions.report.columns.${key}`);
    const money = (field: 'taxable_amount' | 'tds_amount' | 'tcs_amount' | 'net_paid', key: string): DuncitColumn<TaxReportRow> => ({
      field,
      headerName: head(key),
      width: 130,
      type: 'number',
      valueGetter: (row) => fmt(row[field]),
    });
    return [
      {
        field: 'approved_at',
        headerName: head('approved'),
        width: 170,
        type: 'date',
        valueGetter: (row) => formatDateTime(row.approved_at) || EM_DASH,
      },
      { field: 'release_id', headerName: head('release'), minWidth: 180, type: 'text' },
      {
        field: 'kind',
        headerName: head('kind'),
        width: 140,
        type: 'text',
        valueGetter: (row) => t(`finance.taxDeductions.kinds.${row.kind}`),
      },
      { field: 'beneficiary_name', headerName: head('payee'), flex: 1, minWidth: 160, type: 'text' },
      {
        field: 'payee_pan',
        headerName: head('pan'),
        width: 130,
        type: 'text',
        valueGetter: (row) => row.payee_pan || EM_DASH,
      },
      {
        field: 'payee_gstin',
        headerName: head('gstin'),
        width: 160,
        type: 'text',
        valueGetter: (row) => row.payee_gstin || EM_DASH,
      },
      money('taxable_amount', 'taxable'),
      money('tds_amount', 'tds'),
      {
        field: 'tds_status',
        headerName: head('tdsStatus'),
        width: 150,
        type: 'text',
        valueGetter: (row) => t(`finance.taxDeductions.status.${row.tds_status}`),
      },
      money('tcs_amount', 'tcs'),
      {
        field: 'tcs_status',
        headerName: head('tcsStatus'),
        width: 150,
        type: 'text',
        valueGetter: (row) => t(`finance.taxDeductions.status.${row.tcs_status}`),
      },
      money('net_paid', 'net'),
    ];
  }, [t]);
  const fetchRows = useMemo(() => clientTableFetch<TaxReportRow>(rows, searchOf, columns), [rows, columns]);

  return (
    <DuncitTable<TaxReportRow>
      ariaLabel={t('finance.taxDeductions.report.title')}
      tableId="finance-tax-deductions"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('finance.taxDeductions.report.empty')}
      searchPlaceholder={t('finance.taxDeductions.report.search')}
    />
  );
}
