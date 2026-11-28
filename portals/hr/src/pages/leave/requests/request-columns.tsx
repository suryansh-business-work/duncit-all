import { Chip, Stack } from '@mui/material';
import { dateColumn, EM_DASH, rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { HR_HALF_DAY_KEYS, HR_LEAVE_STATUSES, HR_LEAVE_STATUS_COLORS, HR_LEAVE_STATUS_KEYS, hrOptions } from '@duncit/utils';
import EmployeeCell from '../../../components/EmployeeCell';
import type { Translate } from '../../employees/fields/employee-fields.types';
import type { LeaveRequestRow } from '../queries';

export type LeaveDecisionKind = 'approve' | 'decline' | 'cancel';

/** What HR can do with a request: decide a waiting one, cancel a waiting or approved one. */
export function leaveActionsFor(row: LeaveRequestRow): LeaveDecisionKind[] {
  if (row.status === 'PENDING') return ['approve', 'decline', 'cancel'];
  if (row.status === 'APPROVED') return ['cancel'];
  return [];
}

const ACTION_KEYS: Readonly<Record<LeaveDecisionKind, string>> = {
  approve: 'hrOps.leave.action.approve',
  decline: 'hrOps.leave.action.decline',
  cancel: 'hrOps.leave.action.cancel',
};

/** "12 Dec 2026 – 14 Dec 2026", one day, or one day's half. */
function datesOf(row: LeaveRequestRow, t: Translate, formatDay: (day: string) => string): string {
  if (row.start_date === row.end_date) {
    const day = formatDay(row.start_date);
    return row.half_day ? t('hrOps.leave.halfDayOn', { vars: { day, half: t(HR_HALF_DAY_KEYS[row.half_day]) } }) : day;
  }
  return t('hrOps.leave.range', { vars: { from: formatDay(row.start_date), to: formatDay(row.end_date) } });
}

/** The requests table's columns. Fields are hrLeaveRequestsTable's sort and filter keys. */
export function getRequestColumns(
  t: Translate,
  formatDay: (day: string) => string,
  onAction: (kind: LeaveDecisionKind, row: LeaveRequestRow) => void
): DuncitColumn<LeaveRequestRow>[] {
  return [
    { field: 'employee_name', headerName: t('hrOps.leave.col.employee'), type: 'text', flex: 1, minWidth: 190, valueGetter: (row) => row.employee_name, cellRenderer: (row) => <EmployeeCell name={row.employee_name} code={row.employee_code} /> },
    {
      field: 'leave_type_name',
      headerName: t('hrOps.leave.col.type'),
      type: 'text',
      width: 170,
      valueGetter: (row) => row.leave_type_name,
      cellRenderer: (row) => (
        <Stack direction="row" component="span" spacing={0.5} sx={{ alignItems: 'center' }}>
          <span>{row.leave_type_name}</span>
          {!row.paid && <Chip size="small" variant="outlined" label={t('hrOps.leave.unpaid')} />}
        </Stack>
      ),
    },
    { field: 'start_date', headerName: t('hrOps.leave.col.dates'), type: 'text', minWidth: 200, flex: 1, filterable: false, valueGetter: (row) => datesOf(row, t, formatDay) },
    { field: 'days', headerName: t('hrOps.leave.col.days'), type: 'number', width: 90, filterable: false, valueGetter: (row) => row.days },
    {
      field: 'status',
      headerName: t('hrOps.leave.col.status'),
      type: 'enum',
      width: 190,
      options: hrOptions(HR_LEAVE_STATUSES, HR_LEAVE_STATUS_KEYS, t),
      valueGetter: (row) => t(HR_LEAVE_STATUS_KEYS[row.status]),
      cellRenderer: (row) => (
        <Stack direction="row" component="span" spacing={0.5} sx={{ alignItems: 'center' }}>
          <StatusChip status={row.status} colorMap={HR_LEAVE_STATUS_COLORS} label={t(HR_LEAVE_STATUS_KEYS[row.status])} />
          {row.routed_to_hr && row.status === 'PENDING' && <Chip size="small" color="info" variant="outlined" label={t('hrOps.leave.routedToHr')} />}
        </Stack>
      ),
    },
    { field: 'reason', headerName: t('hrOps.leave.col.reason'), type: 'text', width: 220, hide: true, sortable: false, filterable: false, valueGetter: (row) => row.reason ?? EM_DASH },
    dateColumn<LeaveRequestRow>({ headerName: t('hrOps.leave.col.requested'), filterable: false }),
    rowMenuColumn<LeaveRequestRow>({
      ariaLabel: (row) => t('hrOps.leave.actionsFor', { vars: { name: row.employee_name } }),
      items: (row) =>
        leaveActionsFor(row).map(
          (kind): RowMenuItem => ({ key: kind, label: t(ACTION_KEYS[kind]), destructive: kind !== 'approve', onClick: () => onAction(kind, row) })
        ),
    }),
  ];
}
