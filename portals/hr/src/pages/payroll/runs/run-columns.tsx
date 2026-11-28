import type { DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { HrPayrollSource } from '@duncit/gql-types';
import { HR_PAYROLL_RUN_STATUSES, HR_PAYROLL_RUN_STATUS_COLORS, HR_PAYROLL_RUN_STATUS_KEYS, formatMonthKey, hrOptions } from '@duncit/utils';
import type { Translate } from '../../employees/fields/employee-fields.types';
import { PAYROLL_SOURCE_KEYS, payrollMoney } from '../labels';
import type { PayrollRunRow } from '../queries';

const SOURCES: readonly HrPayrollSource[] = ['SCHEDULER', 'MANUAL'];

/**
 * The runs list's columns. Fields are hrPayrollRunsTable's sort and filter
 * keys; a column the server cannot sort or filter on says so.
 */
export function getRunColumns(t: Translate, locale: string, formatDay: (day: string) => string): DuncitColumn<PayrollRunRow>[] {
  return [
    { field: 'month', headerName: t('hrOps.payroll.col.month'), type: 'text', flex: 1, minWidth: 160, filterable: false, valueGetter: (row) => formatMonthKey(row.month, locale) },
    {
      field: 'status',
      headerName: t('hrOps.payroll.col.status'),
      type: 'enum',
      width: 160,
      options: hrOptions(HR_PAYROLL_RUN_STATUSES, HR_PAYROLL_RUN_STATUS_KEYS, t),
      valueGetter: (row) => t(HR_PAYROLL_RUN_STATUS_KEYS[row.status]),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={HR_PAYROLL_RUN_STATUS_COLORS} label={t(HR_PAYROLL_RUN_STATUS_KEYS[row.status])} />,
    },
    {
      field: 'employees',
      headerName: t('hrOps.payroll.col.employees'),
      type: 'number',
      width: 150,
      filterable: false,
      valueGetter: (row) =>
        row.totals.held > 0 ? t('hrOps.payroll.employeesHeld', { vars: { count: row.totals.employees, held: row.totals.held } }) : row.totals.employees,
    },
    { field: 'net', headerName: t('hrOps.payroll.col.net'), type: 'number', width: 160, filterable: false, valueGetter: (row) => payrollMoney(row.totals.net) },
    {
      field: 'scheduled_pay_date',
      headerName: t('hrOps.payroll.col.payDate'),
      type: 'text',
      width: 150,
      sortable: false,
      filterable: false,
      valueGetter: (row) => formatDay(row.scheduled_pay_date),
    },
    {
      field: 'source',
      headerName: t('hrOps.payroll.col.source'),
      type: 'enum',
      width: 140,
      options: hrOptions(SOURCES, PAYROLL_SOURCE_KEYS, t),
      valueGetter: (row) => t(PAYROLL_SOURCE_KEYS[row.source]),
    },
  ];
}
