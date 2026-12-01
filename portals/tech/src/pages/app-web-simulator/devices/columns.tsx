import { Chip, Stack, Typography } from '@mui/material';
import ArchiveIcon from '@mui/icons-material/Archive';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import EditIcon from '@mui/icons-material/Edit';
import UnarchiveIcon from '@mui/icons-material/Unarchive';
import { rowMenuColumn, type DuncitColumn, type Translate } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { timeOf } from '../../security/labels';
import { pixels } from '../shared/format';
import { BROWSER_KEY, NETWORK_KEY, labelOf, optionsOf } from '../shared/labels';
import DevicePreview from './DevicePreview';
import { CATEGORY_KEY } from './labels';
import type { DeviceRow } from './queries';

export interface DeviceHandlers {
  onEdit: (row: DeviceRow) => void;
  onDuplicate: (row: DeviceRow) => void;
  onArchive: (row: DeviceRow) => void;
}

const renderPreview = (row: DeviceRow) => <DevicePreview width={row.width} height={row.height} frame={row.frame} />;

const menu = (t: Translate, handlers: DeviceHandlers): DuncitColumn<DeviceRow> =>
  rowMenuColumn<DeviceRow>({
    headerName: t('shell.common.actions'),
    width: 90,
    ariaLabel: (row) => t('simulatorAdmin.devices.rowMenu', { vars: { name: row.name } }),
    items: (row) => [
      { key: 'edit', label: t('shell.common.edit'), icon: <EditIcon fontSize="small" />, onClick: () => handlers.onEdit(row) },
      { key: 'duplicate', label: t('simulatorAdmin.devices.duplicate'), icon: <ContentCopyIcon fontSize="small" />, onClick: () => handlers.onDuplicate(row) },
      row.archived
        ? { key: 'unarchive', label: t('simulatorAdmin.devices.unarchive'), icon: <UnarchiveIcon fontSize="small" />, onClick: () => handlers.onArchive(row) }
        : { key: 'archive', label: t('simulatorAdmin.devices.archive'), icon: <ArchiveIcon fontSize="small" />, destructive: true, onClick: () => handlers.onArchive(row) },
    ],
  });

/** The device table's columns. Without handlers there are no row actions: the reader may only look. */
export function buildDeviceColumns(t: Translate, handlers: DeviceHandlers | null): DuncitColumn<DeviceRow>[] {
  const stateOf = (row: DeviceRow) => (row.archived ? t('simulatorAdmin.devices.archived') : t('simulatorAdmin.devices.inUse'));
  return [
    { field: 'frame', headerName: t('simulatorAdmin.devices.colPreview'), width: 110, type: 'text', sortable: false, filterable: false, cellRenderer: renderPreview },
    {
      field: 'name',
      headerName: t('shell.common.name'),
      flex: 1,
      minWidth: 220,
      type: 'text',
      cellRenderer: (row) => (
        <Stack sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="subtitle2" noWrap>
              {row.name}
            </Typography>
            {row.is_system && <Chip size="small" variant="outlined" label={t('simulatorAdmin.devices.system')} />}
          </Stack>
          <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
            {row.key}
          </Typography>
        </Stack>
      ),
    },
    { field: 'vendor', headerName: t('simulatorAdmin.devices.vendor'), width: 130, type: 'text' },
    {
      field: 'category',
      headerName: t('simulatorAdmin.devices.kind'),
      width: 130,
      type: 'enum',
      options: optionsOf(CATEGORY_KEY, t),
      valueGetter: (row) => labelOf(CATEGORY_KEY, row.category, t),
    },
    { field: 'width', headerName: t('simulatorAdmin.devices.viewport'), width: 140, type: 'number', valueGetter: (row) => pixels(row.width, row.height) },
    {
      field: 'capture_width',
      headerName: t('simulatorAdmin.devices.capture'),
      width: 150,
      type: 'number',
      sortable: false,
      filterable: false,
      valueGetter: (row) => pixels(row.capture_width, row.capture_height),
    },
    { field: 'scale', headerName: t('simulatorAdmin.devices.scale'), width: 110, type: 'number', filterable: false },
    {
      field: 'browser',
      headerName: t('simulatorAdmin.devices.browser'),
      width: 130,
      type: 'enum',
      options: optionsOf(BROWSER_KEY, t),
      valueGetter: (row) => labelOf(BROWSER_KEY, row.browser, t),
    },
    {
      field: 'network_profile',
      headerName: t('simulatorAdmin.devices.network'),
      width: 150,
      type: 'text',
      sortable: false,
      filterable: false,
      hide: true,
      valueGetter: (row) => labelOf(NETWORK_KEY, row.network_profile, t),
    },
    {
      field: 'archived',
      headerName: t('simulatorAdmin.devices.archived'),
      width: 130,
      type: 'boolean',
      cellRenderer: (row) => <StatusChip status={String(row.archived)} colorMap={{ false: 'success' }} label={stateOf(row)} />,
      valueGetter: stateOf,
    },
    { field: 'updated_at', headerName: t('simulatorAdmin.common.updated'), width: 190, type: 'date', valueGetter: (row) => timeOf(row.updated_at) },
    ...(handlers ? [menu(t, handlers)] : []),
  ];
}
