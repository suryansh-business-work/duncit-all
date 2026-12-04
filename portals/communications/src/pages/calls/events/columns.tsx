import { useMemo } from 'react';
import { Chip, Typography } from '@mui/material';
import { dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import {
  kindLabel,
  kindOptions,
  latencySummary,
  levelLabel,
  levelOptions,
  levelTone,
  modeLabel,
  modeOptions,
  providerLabel,
  providerOptions,
} from '../labels';
import type { CrmCallEvent } from '../queries';

const renderCallId = (row: CrmCallEvent) => (
  <Typography variant="body2" noWrap title={row.log_id} sx={{ fontFamily: 'monospace' }}>
    {row.log_id}
  </Typography>
);

/** The Event Log columns; every filter is one crmCallEventsTable answers. */
export function useCallEventColumns(): DuncitColumn<CrmCallEvent>[] {
  const { t } = useTranslation();
  return useMemo<DuncitColumn<CrmCallEvent>[]>(
    () => [
      dateColumn<CrmCallEvent>({
        field: 'created_at',
        headerName: t('tech.calls.colWhen'),
        hide: false,
        width: 175,
        formatDate: formatDateTime,
      }),
      {
        field: 'level',
        headerName: t('tech.calls.colLevel'),
        width: 110,
        type: 'enum',
        options: levelOptions(t),
        cellRenderer: (row) => <Chip size="small" color={levelTone(row.level)} label={levelLabel(t, row.level)} />,
        valueGetter: (row) => levelLabel(t, row.level),
      },
      {
        field: 'kind',
        headerName: t('tech.calls.colKind'),
        width: 130,
        type: 'enum',
        options: kindOptions(t),
        valueGetter: (row) => kindLabel(t, row.kind),
      },
      {
        field: 'provider',
        headerName: t('tech.calls.colCarrier'),
        width: 110,
        type: 'enum',
        options: providerOptions(t),
        valueGetter: (row) => providerLabel(t, row.provider),
      },
      {
        field: 'mode',
        headerName: t('tech.calls.colMode'),
        width: 110,
        type: 'enum',
        options: modeOptions(t),
        sortable: false,
        valueGetter: (row) => modeLabel(t, row.mode),
      },
      {
        field: 'message',
        headerName: t('tech.calls.colMessage'),
        flex: 1,
        minWidth: 260,
        type: 'text',
        sortable: false,
        filterable: false,
        valueGetter: (row) => row.message,
      },
      {
        field: 'total_ms',
        headerName: t('tech.calls.colLatency'),
        width: 260,
        type: 'text',
        sortable: false,
        filterable: false,
        valueGetter: (row) => latencySummary(t, row) || EM_DASH,
      },
      {
        field: 'log_id',
        headerName: t('tech.calls.colCallId'),
        width: 220,
        type: 'text',
        sortable: false,
        cellRenderer: renderCallId,
        valueGetter: (row) => row.log_id,
      },
    ],
    [t]
  );
}
