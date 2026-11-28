import { Stack, Typography } from '@mui/material';
import { EM_DASH, dateColumn, rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { HR_HALF_DAY_KEYS, HR_LEAVE_STATUSES, HR_LEAVE_STATUS_COLORS, HR_LEAVE_STATUS_KEYS, hrOptions } from '@duncit/utils';
import { dayCount, dayRange, type Translate } from '../../lib/hr-format';
import type { LeaveRequestRow } from './queries';

interface ColumnArgs {
  t: Translate;
  /** The team table leads with who asked. */
  withEmployee: boolean;
  /** The row's actions; an empty list shows no menu. */
  actions: (row: LeaveRequestRow) => RowMenuItem[];
  menuLabel: (row: LeaveRequestRow) => string;
}

const renderEmployee = (row: LeaveRequestRow) => (
  <Stack component="span" sx={{ alignItems: 'flex-start' }}>
    <Typography variant="body2" component="span" noWrap sx={{ fontWeight: 'fontWeightMedium' }}>
      {row.employee_name}
    </Typography>
    <Typography variant="caption" component="span" noWrap sx={{ color: 'text.secondary' }}>
      {row.employee_code}
    </Typography>
  </Stack>
);

/**
 * The columns both leave tables share. Fields are the server's sort and filter
 * keys (LEAVE_TABLE_CONFIG), so sorting by dates or filtering by status runs
 * over every request, not just the page on screen.
 */
export function leaveRequestColumns({ t, withEmployee, actions, menuLabel }: ColumnArgs): DuncitColumn<LeaveRequestRow>[] {
  const statusLabel = (row: LeaveRequestRow) => t(HR_LEAVE_STATUS_KEYS[row.status]);
  const dates = (row: LeaveRequestRow) => {
    const range = dayRange(t, row.start_date, row.end_date);
    return row.half_day ? `${range} · ${t(HR_HALF_DAY_KEYS[row.half_day])}` : range;
  };
  const employee: DuncitColumn<LeaveRequestRow>[] = withEmployee
    ? [
        {
          field: 'employee_name',
          headerName: t('employeeSelf.leave.col.employee'),
          type: 'text',
          flex: 1,
          minWidth: 180,
          valueGetter: (row) => row.employee_name,
          cellRenderer: renderEmployee,
        },
      ]
    : [];
  return [
    ...employee,
    {
      field: 'leave_type_name',
      headerName: t('employeeSelf.leave.col.type'),
      type: 'text',
      flex: 1,
      minWidth: 150,
      valueGetter: (row) => row.leave_type_name,
    },
    { field: 'start_date', headerName: t('employeeSelf.leave.col.dates'), type: 'text', minWidth: 200, filterable: false, valueGetter: dates },
    { field: 'days', headerName: t('employeeSelf.leave.col.days'), type: 'number', width: 110, filterable: false, valueGetter: (row) => dayCount(t, row.days) },
    {
      field: 'status',
      headerName: t('employeeSelf.leave.col.status'),
      type: 'enum',
      width: 140,
      options: hrOptions(HR_LEAVE_STATUSES, HR_LEAVE_STATUS_KEYS, t),
      valueGetter: statusLabel,
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={HR_LEAVE_STATUS_COLORS} label={statusLabel(row)} />,
    },
    {
      field: 'reason',
      headerName: t('employeeSelf.leave.col.reason'),
      type: 'text',
      minWidth: 180,
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.reason ?? EM_DASH,
    },
    {
      field: 'decision_note',
      headerName: t('employeeSelf.leave.col.note'),
      type: 'text',
      minWidth: 180,
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.decision_note ?? EM_DASH,
    },
    dateColumn<LeaveRequestRow>({
      field: 'created_at',
      headerName: t('employeeSelf.leave.col.requested'),
      hide: false,
      width: 160,
    }),
    rowMenuColumn<LeaveRequestRow>({ ariaLabel: menuLabel, items: actions }),
  ];
}
