import { actionsColumn, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { HR_LEAVE_ACCRUALS, HR_LEAVE_ACCRUAL_KEYS, hrOptions } from '@duncit/utils';
import type { Translate } from '../../employees/fields/employee-fields.types';
import type { LeaveTypeRecord } from '../queries';

const ACTIVE_COLORS = { ACTIVE: 'success', OFF: 'default' } as const;

/** The leave types' columns, searched, sorted and filtered here in the browser (the list is short). */
export function getTypeColumns(t: Translate, onEdit: (type: LeaveTypeRecord) => void): DuncitColumn<LeaveTypeRecord>[] {
  const yesNo = (value: boolean) => (value ? t('hrOps.common.yes') : t('hrOps.common.no'));
  return [
    { field: 'name', headerName: t('hrOps.leave.type.name'), type: 'text', flex: 1, minWidth: 180, valueGetter: (row) => row.name },
    { field: 'code', headerName: t('hrOps.leave.type.code'), type: 'text', width: 110, valueGetter: (row) => row.code },
    { field: 'paid', headerName: t('hrOps.leave.type.paidShort'), type: 'boolean', width: 100, valueGetter: (row) => yesNo(row.paid) },
    { field: 'annual_quota', headerName: t('hrOps.leave.type.quotaShort'), type: 'number', width: 130, valueGetter: (row) => row.annual_quota },
    {
      field: 'accrual',
      headerName: t('hrOps.leave.type.accrual'),
      type: 'enum',
      width: 220,
      options: hrOptions(HR_LEAVE_ACCRUALS, HR_LEAVE_ACCRUAL_KEYS, t),
      valueGetter: (row) => t(HR_LEAVE_ACCRUAL_KEYS[row.accrual]),
    },
    { field: 'carry_forward_max', headerName: t('hrOps.leave.type.carryShort'), type: 'number', width: 140, valueGetter: (row) => row.carry_forward_max },
    { field: 'allow_half_day', headerName: t('hrOps.leave.type.halfDayShort'), type: 'boolean', width: 120, valueGetter: (row) => yesNo(row.allow_half_day) },
    {
      field: 'active',
      headerName: t('hrOps.leave.type.activeShort'),
      type: 'boolean',
      width: 120,
      valueGetter: (row) => yesNo(row.active),
      cellRenderer: (row) => (
        <StatusChip status={row.active ? 'ACTIVE' : 'OFF'} colorMap={ACTIVE_COLORS} label={row.active ? t('hrOps.leave.type.on') : t('hrOps.leave.type.off')} />
      ),
    },
    actionsColumn<LeaveTypeRecord>({ onEdit, edit: { title: (row) => t('hrOps.leave.type.editTitle', { vars: { name: row.name } }) } }),
  ];
}
