import { Chip } from '@mui/material';
import type { useTranslation } from '@duncit/shell';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import type { InstalledVersionRow, InstalledVersionState } from './queries';

type Translate = ReturnType<typeof useTranslation>['t'];

export const STATE_KEY: Record<InstalledVersionState, string> = {
  LIVE: 'techMobile.installStateLive',
  NEWER: 'techMobile.installStateNewer',
  OUTDATED: 'techMobile.installStateOutdated',
  NOT_REPORTED: 'techMobile.installStateNotReported',
  UNCOMPARED: 'techMobile.installStateUncompared',
};

const STATE_COLOR: Record<InstalledVersionState, 'success' | 'info' | 'warning' | 'default'> = {
  LIVE: 'success',
  NEWER: 'info',
  OUTDATED: 'warning',
  NOT_REPORTED: 'default',
  UNCOMPARED: 'default',
};

/** One row per installed version: where it stands against the store, and how many run it. */
export function makeInstallColumns(t: Translate): DuncitColumn<InstalledVersionRow>[] {
  const options = (Object.keys(STATE_KEY) as InstalledVersionState[]).map((value) => ({ value, label: t(STATE_KEY[value]) }));
  return [
    {
      field: 'version',
      headerName: t('techMobile.colInstalledVersion'),
      flex: 1,
      minWidth: 130,
      type: 'text',
      valueGetter: (row) => row.version || t('techMobile.installStateNotReported'),
    },
    {
      field: 'state',
      headerName: t('techMobile.colInstallState'),
      width: 170,
      type: 'enum',
      options,
      cellRenderer: (row) => <Chip size="small" color={STATE_COLOR[row.state]} label={t(STATE_KEY[row.state])} />,
      valueGetter: (row) => row.state,
    },
    { field: 'devices', headerName: t('techMobile.colDevices'), width: 120, type: 'number', valueGetter: (row) => row.devices },
    { field: 'users', headerName: t('techMobile.colUsers'), width: 120, type: 'number', valueGetter: (row) => row.users },
    dateColumn<InstalledVersionRow>({ field: 'last_seen_at', headerName: t('techMobile.colLastSeen'), width: 175, hide: false }),
  ];
}
