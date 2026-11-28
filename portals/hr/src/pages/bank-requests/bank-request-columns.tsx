import { dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { HR_BANK_REQUEST_STATUSES, HR_BANK_REQUEST_STATUS_COLORS, HR_BANK_REQUEST_STATUS_KEYS, hrOptions } from '@duncit/utils';
import EmployeeCell from '../../components/EmployeeCell';
import type { Translate } from '../employees/fields/employee-fields.types';
import type { BankRequestRow } from './queries';

/**
 * The salary-account changes' columns. Fields are hrBankChangeRequestsTable's
 * sort and filter keys; the account number is masked to its last four.
 */
export function getBankRequestColumns(t: Translate): DuncitColumn<BankRequestRow>[] {
  const fixed = { sortable: false, filterable: false } as const;
  return [
    { field: 'employee_name', headerName: t('hrOps.bank.col.employee'), type: 'text', flex: 1, minWidth: 190, valueGetter: (row) => row.employee_name, cellRenderer: (row) => <EmployeeCell name={row.employee_name} code={row.employee_code} /> },
    { field: 'account_number_masked', headerName: t('hrOps.bank.col.account'), type: 'text', width: 160, ...fixed, valueGetter: (row) => row.account_number_masked },
    { field: 'ifsc', headerName: t('hrOps.bank.col.ifsc'), type: 'text', width: 140, ...fixed, valueGetter: (row) => row.ifsc },
    { field: 'bank_name', headerName: t('hrOps.bank.col.bank'), type: 'text', width: 170, ...fixed, valueGetter: (row) => row.bank_name ?? EM_DASH },
    {
      field: 'status',
      headerName: t('hrOps.bank.col.status'),
      type: 'enum',
      width: 160,
      options: hrOptions(HR_BANK_REQUEST_STATUSES, HR_BANK_REQUEST_STATUS_KEYS, t),
      valueGetter: (row) => t(HR_BANK_REQUEST_STATUS_KEYS[row.status]),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={HR_BANK_REQUEST_STATUS_COLORS} label={t(HR_BANK_REQUEST_STATUS_KEYS[row.status])} />,
    },
    dateColumn<BankRequestRow>({ headerName: t('hrOps.bank.col.requested'), hide: false, width: 150, filterable: false }),
  ];
}
