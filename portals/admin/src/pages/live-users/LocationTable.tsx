import { useMemo } from 'react';
import { Typography } from '@mui/material';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import type { LiveUsersLocationRow } from './documents';
import { growthColor, growthText } from './format';

const rowId = (row: LiveUsersLocationRow) => row.location_id ?? 'no-city';
const searchOf = (row: LiveUsersLocationRow) => `${row.city} ${row.state} ${row.country}`;

const renderGrowth = (row: LiveUsersLocationRow) => (
  <Typography variant="body2" component="span" sx={{ color: growthColor(row.growth_pct), fontWeight: 600 }}>
    {growthText(row.growth_pct)}
  </Typography>
);

/** Every city: registered members per sign-up platform, new in the period, growth and who is active now. */
export default function LocationTable({ rows }: Readonly<{ rows: readonly LiveUsersLocationRow[] }>) {
  const { t } = useTranslation();
  const named = useMemo(
    () => rows.map((row) => (row.location_id ? row : { ...row, city: t('admin.liveUsers.table.noCity') })),
    [rows, t]
  );
  const columns = useMemo<DuncitColumn<LiveUsersLocationRow>[]>(
    () => [
      { field: 'city', headerName: t('admin.liveUsers.table.city'), type: 'text', flex: 1.2, minWidth: 160 },
      { field: 'state', headerName: t('admin.liveUsers.table.state'), type: 'text', flex: 1, minWidth: 140 },
      { field: 'country', headerName: t('admin.liveUsers.table.country'), type: 'text', flex: 1, minWidth: 120 },
      { field: 'total', headerName: t('admin.liveUsers.table.total'), type: 'number', width: 130 },
      { field: 'android', headerName: t('admin.liveUsers.platform.android'), type: 'number', width: 120 },
      { field: 'ios', headerName: t('admin.liveUsers.platform.ios'), type: 'number', width: 110 },
      { field: 'mweb', headerName: t('admin.liveUsers.platform.mweb'), type: 'number', width: 110 },
      { field: 'in_range', headerName: t('admin.liveUsers.table.inRange'), type: 'number', width: 140 },
      { field: 'growth_pct', headerName: t('admin.liveUsers.table.growth'), type: 'number', width: 120, cellRenderer: renderGrowth },
      { field: 'active_now', headerName: t('admin.liveUsers.table.activeNow'), type: 'number', width: 130 },
    ],
    [t]
  );
  const fetchRows = useMemo(() => clientTableFetch<LiveUsersLocationRow>(named, searchOf, columns), [named, columns]);

  return (
    <DuncitTable<LiveUsersLocationRow>
      ariaLabel={t('admin.liveUsers.table.title')}
      tableId="admin-live-users-cities"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={rowId}
      emptyText={t('admin.liveUsers.table.empty')}
      defaultSort={{ field: 'total', dir: 'desc' }}
      defaultPageSize={10}
    />
  );
}
