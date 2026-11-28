import type { DuncitColumn } from '@duncit/table';
import type { Translate } from '../../../fields/employee-fields.types';
import type { LeaveBalanceRow } from '../../../../leave/queries';

type Figure = 'granted' | 'carried' | 'adjusted' | 'taken' | 'pending';

// Every key is written out so the translation gate sees each one as a literal.
const FIGURES: readonly { field: Figure; key: string }[] = [
  { field: 'granted', key: 'hrOps.leave.balance.granted' },
  { field: 'carried', key: 'hrOps.leave.balance.carried' },
  { field: 'adjusted', key: 'hrOps.leave.balance.adjusted' },
  { field: 'taken', key: 'hrOps.leave.balance.taken' },
  { field: 'pending', key: 'hrOps.leave.balance.pending' },
];

/** One row per leave type: what was granted, carried in, adjusted, taken, waiting, and what is left (unpaid leave keeps no balance). */
export function getBalanceColumns(t: Translate): DuncitColumn<LeaveBalanceRow>[] {
  return [
    { field: 'leave_type.name', headerName: t('hrOps.leave.balance.type'), type: 'text', flex: 1, minWidth: 170, valueGetter: (row) => row.leave_type.name },
    ...FIGURES.map(({ field, key }): DuncitColumn<LeaveBalanceRow> => ({ field, headerName: t(key), type: 'number', width: 110, valueGetter: (row) => row[field] })),
    {
      field: 'available',
      headerName: t('hrOps.leave.balance.available'),
      type: 'number',
      width: 120,
      // The API leaves `available` null exactly for unpaid leave, which keeps no balance.
      valueGetter: (row) => row.available ?? t('hrOps.leave.unpaid'),
    },
  ];
}
