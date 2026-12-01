import { Stack, Switch, Typography } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { rowMenuColumn, type DuncitColumn, type Translate } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { timeOf } from '../../../security/labels';
import EnvironmentChip from '../../shared/EnvironmentChip';
import { ENVIRONMENT_KEY, labelOf, optionsOf } from '../../shared/labels';
import { APPLICATION_KIND_KEY, HEALTH_COLOR, HEALTH_KEY } from './labels';
import type { ApplicationRow } from './queries';

export interface ApplicationHandlers {
  onEdit: (row: ApplicationRow) => void;
  onCheck: (row: ApplicationRow) => void;
  onToggle: (row: ApplicationRow) => void;
}

/** A production row says so twice: its colour and a warning sign. */
const renderEnvironment = (row: ApplicationRow) => (
  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
    {row.environment === 'PRODUCTION' && <WarningAmberIcon fontSize="small" color="error" aria-hidden />}
    <EnvironmentChip environment={row.environment} />
  </Stack>
);

const renderName = (row: ApplicationRow) => (
  <Stack sx={{ minWidth: 0 }}>
    <Typography variant="subtitle2" noWrap>
      {row.name}
    </Typography>
    <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
      {row.key}
    </Typography>
  </Stack>
);

export function buildApplicationColumns(t: Translate, handlers: ApplicationHandlers): DuncitColumn<ApplicationRow>[] {
  return [
    { field: 'name', headerName: t('simulatorAdmin.common.application'), flex: 1, minWidth: 200, type: 'text', cellRenderer: renderName },
    { field: 'environment', headerName: t('simulatorAdmin.common.environment'), width: 160, type: 'enum', options: optionsOf(ENVIRONMENT_KEY, t), cellRenderer: renderEnvironment },
    {
      field: 'kind',
      headerName: t('simulatorAdmin.applications.kindCol'),
      width: 120,
      type: 'enum',
      options: optionsOf(APPLICATION_KIND_KEY, t),
      valueGetter: (row) => labelOf(APPLICATION_KIND_KEY, row.kind, t),
    },
    { field: 'base_url', headerName: t('simulatorAdmin.applications.baseUrl'), flex: 1, minWidth: 220, type: 'text', sortable: false, filterable: false },
    {
      field: 'enabled',
      headerName: t('simulatorAdmin.applications.enabled'),
      width: 120,
      type: 'boolean',
      cellRenderer: (row) => (
        <Switch
          size="small"
          checked={row.enabled}
          onChange={() => handlers.onToggle(row)}
          slotProps={{ input: { 'aria-label': t('simulatorAdmin.applications.enabledOf', { vars: { name: row.name } }) } }}
        />
      ),
    },
    { field: 'ai_allowed', headerName: t('simulatorAdmin.applications.ai'), width: 120, type: 'boolean', sortable: false, filterable: false },
    {
      field: 'health_status',
      headerName: t('simulatorAdmin.applications.healthCol'),
      width: 150,
      type: 'enum',
      options: optionsOf(HEALTH_KEY, t),
      cellRenderer: (row) => <StatusChip status={row.health_status} colorMap={HEALTH_COLOR} label={labelOf(HEALTH_KEY, row.health_status, t)} />,
      valueGetter: (row) => labelOf(HEALTH_KEY, row.health_status, t),
    },
    {
      field: 'health_checked_at',
      headerName: t('simulatorAdmin.applications.checked'),
      width: 190,
      type: 'date',
      sortable: false,
      filterable: false,
      valueGetter: (row) => timeOf(row.health_checked_at),
    },
    { field: 'updated_at', headerName: t('simulatorAdmin.common.updated'), width: 190, type: 'date', valueGetter: (row) => timeOf(row.updated_at) },
    rowMenuColumn<ApplicationRow>({
      headerName: t('shell.common.actions'),
      width: 90,
      ariaLabel: (row) => t('simulatorAdmin.applications.rowMenu', { vars: { name: row.name } }),
      items: (row) => [
        { key: 'edit', label: t('shell.common.edit'), icon: <EditIcon fontSize="small" />, onClick: () => handlers.onEdit(row) },
        { key: 'check', label: t('simulatorAdmin.applications.check'), icon: <MonitorHeartIcon fontSize="small" />, onClick: () => handlers.onCheck(row) },
      ],
    }),
  ];
}
