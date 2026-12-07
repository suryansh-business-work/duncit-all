import { Chip } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import type { DuncitColumn } from '@duncit/table';
import { DuncitIconButton } from '@duncit/buttons';

import type { Translate } from '../i18n';
import { LOG_KINDS, LOG_SOURCES, LOG_STATUSES, logKindLabel, logSourceLabel, logStatusLabel, statusTone } from '../labels';
import type { IntegrationLog } from '../types';

interface Deps {
  t: Translate;
  formatDateTime: (iso: string) => string;
  onView: (row: IntegrationLog) => void;
}

const options = (values: readonly string[], label: (value: string) => string) => values.map((value) => ({ value, label: label(value) }));

/** The integration log's columns — every filter and sort is one onboardingIntegrationLogsTable allows. */
export function logColumns({ t, formatDateTime, onView }: Deps): DuncitColumn<IntegrationLog>[] {
  const ns = 'onboardingIntegrations.logs';
  return [
    { field: 'created_at', headerName: t(`${ns}.when`), type: 'date', minWidth: 170, valueGetter: (row) => (row.created_at ? formatDateTime(row.created_at) : '') },
    { field: 'kind', headerName: t(`${ns}.kind`), type: 'enum', options: options(LOG_KINDS, (v) => logKindLabel(t, v)), minWidth: 140, valueGetter: (row) => logKindLabel(t, row.kind) },
    {
      field: 'status',
      headerName: t(`${ns}.status`),
      type: 'enum',
      options: options(LOG_STATUSES, (v) => logStatusLabel(t, v)),
      minWidth: 110,
      valueGetter: (row) => logStatusLabel(t, row.status),
      cellRenderer: (row) => <Chip size="small" color={statusTone(row.status)} label={logStatusLabel(t, row.status)} />,
    },
    {
      field: 'source',
      headerName: t(`${ns}.source`),
      type: 'enum',
      options: options(LOG_SOURCES, (v) => logSourceLabel(t, v)),
      minWidth: 110,
      sortable: false,
      valueGetter: (row) => (row.source ? logSourceLabel(t, row.source) : ''),
    },
    { field: 'integration', headerName: t(`${ns}.integration`), type: 'text', minWidth: 120, sortable: false, valueGetter: (row) => row.integration },
    { field: 'event_type', headerName: t(`${ns}.event`), type: 'text', minWidth: 180, valueGetter: (row) => row.event_type },
    { field: 'request_no', headerName: t(`${ns}.requestNo`), type: 'text', minWidth: 130, sortable: false, filterable: false, valueGetter: (row) => row.request_no },
    {
      field: 'duration_ms',
      headerName: t(`${ns}.duration`),
      type: 'number',
      minWidth: 100,
      filterable: false,
      valueGetter: (row) => t(`${ns}.durationMs`, { vars: { ms: row.duration_ms } }),
    },
    { field: 'error', headerName: t(`${ns}.error`), type: 'text', flex: 1, minWidth: 200, sortable: false, filterable: false, valueGetter: (row) => row.error },
    {
      field: 'actions',
      headerName: '',
      type: 'actions',
      width: 70,
      cellRenderer: (row) => (
        <DuncitIconButton size="small" aria-label={t(`${ns}.view`)} onClick={() => onView(row)} data-testid={`log-view-${row.id}`}>
          <VisibilityIcon fontSize="small" />
        </DuncitIconButton>
      ),
    },
  ];
}
