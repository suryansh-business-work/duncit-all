import { Stack, Typography } from '@mui/material';
import type { DuncitColumn, Translate } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { orDash, timeOf } from '../../security/labels';
import EnvironmentChip from '../shared/EnvironmentChip';
import { ENVIRONMENT_KEY, labelOf, optionsOf } from '../shared/labels';
import { ACCOUNT_STATUS_COLOR, ACCOUNT_STATUS_KEY, AUTH_TYPE_KEY, ROTATION_COLOR, ROTATION_KEY, STORED_STATUS_KEY, applicationLabel, stateOf } from './labels';
import type { AccountRow } from './queries';

const renderAccount = (row: AccountRow) => (
  <Stack sx={{ minWidth: 0 }}>
    <Typography variant="subtitle2" noWrap>
      {row.label}
    </Typography>
    <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
      {row.identifier_hint}
    </Typography>
  </Stack>
);

const renderEnvironment = (row: AccountRow) => <EnvironmentChip environment={row.environment} />;

/** The vault's columns. Only what the server can answer is offered to sort or filter on. */
export function buildAccountColumns(t: Translate): DuncitColumn<AccountRow>[] {
  return [
    { field: 'label', headerName: t('simulatorAdmin.vault.account'), flex: 1, minWidth: 220, type: 'text', cellRenderer: renderAccount },
    { field: 'application_key', headerName: t('simulatorAdmin.common.application'), width: 160, type: 'text', valueGetter: (row) => applicationLabel(row.application_key, t) },
    { field: 'environment', headerName: t('simulatorAdmin.common.environment'), width: 140, type: 'enum', options: optionsOf(ENVIRONMENT_KEY, t), cellRenderer: renderEnvironment },
    { field: 'role_label', headerName: t('simulatorAdmin.vault.purpose'), width: 180, type: 'text' },
    {
      field: 'auth_type',
      headerName: t('simulatorAdmin.vault.method'),
      width: 200,
      type: 'enum',
      sortable: false,
      options: optionsOf(AUTH_TYPE_KEY, t),
      valueGetter: (row) => labelOf(AUTH_TYPE_KEY, row.auth_type, t),
    },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      width: 130,
      type: 'enum',
      options: optionsOf(STORED_STATUS_KEY, t),
      cellRenderer: (row) => <StatusChip status={stateOf(row)} colorMap={ACCOUNT_STATUS_COLOR} label={labelOf(ACCOUNT_STATUS_KEY, stateOf(row), t)} />,
      valueGetter: (row) => labelOf(ACCOUNT_STATUS_KEY, stateOf(row), t),
    },
    {
      field: 'rotation_status',
      headerName: t('simulatorAdmin.vault.rotationCol'),
      width: 150,
      type: 'enum',
      options: optionsOf(ROTATION_KEY, t),
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <StatusChip status={row.rotation_status} colorMap={ROTATION_COLOR} label={labelOf(ROTATION_KEY, row.rotation_status, t)} />,
      valueGetter: (row) => labelOf(ROTATION_KEY, row.rotation_status, t),
    },
    { field: 'ai_allowed', headerName: t('simulatorAdmin.vault.aiCol'), width: 120, type: 'boolean', sortable: false },
    { field: 'owner_name', headerName: t('simulatorAdmin.vault.owner'), width: 170, type: 'text', sortable: false, filterable: false, valueGetter: (row) => orDash(row.owner_name) },
    { field: 'last_success_at', headerName: t('simulatorAdmin.vault.lastSuccess'), width: 190, type: 'date', filterable: false, valueGetter: (row) => timeOf(row.last_success_at) },
    { field: 'last_used_at', headerName: t('simulatorAdmin.vault.lastUsed'), width: 190, type: 'date', valueGetter: (row) => timeOf(row.last_used_at) },
    { field: 'expires_at', headerName: t('simulatorAdmin.vault.expires'), width: 190, type: 'date', valueGetter: (row) => timeOf(row.expires_at) },
  ];
}
