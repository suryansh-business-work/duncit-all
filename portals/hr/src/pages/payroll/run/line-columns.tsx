import { EM_DASH, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { HR_PAYOUT_STATUSES, HR_PAYOUT_STATUS_COLORS, HR_PAYOUT_STATUS_KEYS, HR_PAYROLL_ISSUES, HR_PAYROLL_ISSUE_KEYS, hrOptions } from '@duncit/utils';
import EmployeeCell from '../../../components/EmployeeCell';
import type { Translate } from '../../employees/fields/employee-fields.types';
import { payrollMoney } from '../labels';
import type { PayrollLineRow } from '../queries';
import IssueChips from './IssueChips';

const renderEmployee = (row: PayrollLineRow) => <EmployeeCell name={row.employee_name} code={row.employee_code} />;

/**
 * A run's salary columns. Fields are hrPayrollLinesTable's sort and filter
 * keys; the rest say they cannot be sorted or filtered.
 */
export function getLineColumns(t: Translate): DuncitColumn<PayrollLineRow>[] {
  const fixed = { sortable: false, filterable: false } as const;
  return [
    { field: 'employee_name', headerName: t('hrOps.payroll.col.employee'), type: 'text', flex: 1, minWidth: 200, filterable: false, valueGetter: (row) => row.employee_name, cellRenderer: renderEmployee },
    { field: 'department', headerName: t('hrOps.payroll.col.department'), type: 'text', width: 150, valueGetter: (row) => row.department ?? EM_DASH },
    { field: 'payable_days', headerName: t('hrOps.payroll.col.payableDays'), type: 'number', width: 120, ...fixed, valueGetter: (row) => row.payable_days },
    { field: 'lop_days', headerName: t('hrOps.payroll.col.lopDays'), type: 'number', width: 110, filterable: false, valueGetter: (row) => row.lop_days },
    { field: 'gross', headerName: t('hrOps.payroll.col.gross'), type: 'number', width: 140, filterable: false, valueGetter: (row) => payrollMoney(row.gross, row.currency) },
    { field: 'deductions_total', headerName: t('hrOps.payroll.col.deductions'), type: 'number', width: 140, ...fixed, valueGetter: (row) => payrollMoney(row.deductions_total, row.currency) },
    { field: 'net', headerName: t('hrOps.payroll.col.net'), type: 'number', width: 140, filterable: false, valueGetter: (row) => payrollMoney(row.net, row.currency) },
    {
      field: 'issues',
      headerName: t('hrOps.payroll.col.issues'),
      type: 'enum',
      width: 240,
      sortable: false,
      options: hrOptions(HR_PAYROLL_ISSUES, HR_PAYROLL_ISSUE_KEYS, t),
      valueGetter: (row) => row.issues.map((issue) => t(HR_PAYROLL_ISSUE_KEYS[issue])).join(', '),
      cellRenderer: (row) => <IssueChips issues={row.issues} held={!!row.hold} />,
    },
    {
      field: 'payout_status',
      headerName: t('hrOps.payroll.col.payout'),
      type: 'enum',
      width: 140,
      sortable: false,
      options: hrOptions(HR_PAYOUT_STATUSES, HR_PAYOUT_STATUS_KEYS, t),
      valueGetter: (row) => (row.payout ? t(HR_PAYOUT_STATUS_KEYS[row.payout.status]) : EM_DASH),
      cellRenderer: (row) =>
        row.payout ? <StatusChip status={row.payout.status} colorMap={HR_PAYOUT_STATUS_COLORS} label={t(HR_PAYOUT_STATUS_KEYS[row.payout.status])} /> : EM_DASH,
    },
  ];
}
