import { EM_DASH, type DuncitColumn } from '@duncit/table';
import { HR_PAYROLL_RUN_STATUS_KEYS, formatMoney, formatMonthKey } from '@duncit/utils';
import type { useTranslation } from '@duncit/app-settings';
import { RunStatusChip } from './payroll-chips';
import type { PayrollRunRow } from './queries';

type Translate = ReturnType<typeof useTranslation>['t'];

export interface RunColumnContext {
  t: Translate;
  locale: string;
  /** Renders a stored `YYYY-MM-DD` day in the admin's date pattern, without moving it across zones. */
  formatDay: (value: string) => string;
}

/**
 * The runs list. Only month, status, employees and net pay sort — the fields
 * the server's table contract allows; the status itself is chosen by the tabs.
 */
export function buildRunColumns({ t, locale, formatDay }: RunColumnContext): DuncitColumn<PayrollRunRow>[] {
  return [
    {
      field: 'month',
      headerName: t('financePayroll.list.colMonth'),
      flex: 1,
      minWidth: 170,
      type: 'text',
      filterable: false,
      valueGetter: (r) => formatMonthKey(r.month, locale),
    },
    {
      field: 'status',
      headerName: t('financePayroll.list.colStatus'),
      width: 170,
      type: 'text',
      filterable: false,
      cellRenderer: (r: PayrollRunRow) => <RunStatusChip status={r.status} />,
      valueGetter: (r) => t(HR_PAYROLL_RUN_STATUS_KEYS[r.status]),
    },
    {
      field: 'employees',
      headerName: t('financePayroll.list.colEmployees'),
      width: 130,
      type: 'number',
      filterable: false,
      valueGetter: (r) => r.totals.employees,
    },
    {
      field: 'net',
      headerName: t('financePayroll.list.colNet'),
      width: 170,
      type: 'number',
      filterable: false,
      valueGetter: (r) => formatMoney(r.totals.net, { decimals: 2 }),
    },
    {
      field: 'scheduled_pay_date',
      headerName: t('financePayroll.list.colScheduled'),
      width: 180,
      type: 'date',
      sortable: false,
      filterable: false,
      valueGetter: (r) => formatDay(r.scheduled_pay_date),
    },
    {
      field: 'pay_on',
      headerName: t('financePayroll.list.colPayOn'),
      width: 160,
      type: 'date',
      sortable: false,
      filterable: false,
      valueGetter: (r) => (r.pay_on ? formatDay(r.pay_on) : EM_DASH),
    },
  ];
}
