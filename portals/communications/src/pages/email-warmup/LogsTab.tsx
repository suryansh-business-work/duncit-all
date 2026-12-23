import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Typography } from '@mui/material';
import { DuncitTable, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { KIND_KEYS, PLACEMENT_COLORS, PLACEMENT_KEYS, SEND_STATUS_COLORS, SEND_STATUS_KEYS, labelOf, optionsOf } from './labels';
import { WARMUP_MESSAGES_TABLE, type WarmupMessageRow } from './queries';

const getRowId = (row: WarmupMessageRow) => row.id;

/** Logs tab: every warm-up mail and reply, sent or not, and where it landed. */
export default function LogsTab() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<WarmupMessageRow>(client, WARMUP_MESSAGES_TABLE, 'emailWarmupMessagesTable');
  const columns = useMemo<DuncitColumn<WarmupMessageRow>[]>(
    () => [
      dateColumn<WarmupMessageRow>({ field: 'sent_at', headerName: t('emailWarmup.col.when'), hide: false, width: 175, formatDate: formatDateTime }),
      { field: 'kind', headerName: t('emailWarmup.col.kind'), width: 100, type: 'enum', options: optionsOf(t, KIND_KEYS, ['SEND', 'REPLY']), valueGetter: (row) => labelOf(t, KIND_KEYS, row.kind) },
      { field: 'from_email', headerName: t('emailWarmup.col.from'), flex: 1, minWidth: 180, type: 'text' },
      { field: 'to_email', headerName: t('emailWarmup.col.to'), flex: 1, minWidth: 180, type: 'text' },
      { field: 'subject', headerName: t('emailWarmup.col.subject'), flex: 1, minWidth: 180, type: 'text', sortable: false, filterable: false },
      {
        field: 'status',
        headerName: t('emailWarmup.col.status'),
        width: 120,
        type: 'enum',
        options: optionsOf(t, SEND_STATUS_KEYS),
        cellRenderer: (row) => <StatusChip size="small" status={row.status} colorMap={SEND_STATUS_COLORS} label={labelOf(t, SEND_STATUS_KEYS, row.status)} />,
        valueGetter: (row) => labelOf(t, SEND_STATUS_KEYS, row.status),
      },
      {
        field: 'placement',
        headerName: t('emailWarmup.col.placement'),
        width: 140,
        type: 'enum',
        options: optionsOf(t, PLACEMENT_KEYS),
        cellRenderer: (row) => <StatusChip size="small" status={row.placement} colorMap={PLACEMENT_COLORS} label={labelOf(t, PLACEMENT_KEYS, row.placement)} />,
        valueGetter: (row) => labelOf(t, PLACEMENT_KEYS, row.placement),
      },
      {
        field: 'error',
        headerName: t('emailWarmup.col.note'),
        flex: 1,
        minWidth: 200,
        type: 'text',
        sortable: false,
        filterable: false,
        cellRenderer: (row) => (
          <Typography variant="body2" noWrap title={row.error} sx={{ color: row.error ? 'error.main' : 'text.secondary' }}>
            {row.error || [row.rescued ? t('emailWarmup.note.rescued') : '', row.replied ? t('emailWarmup.note.replied') : ''].filter(Boolean).join(' · ')}
          </Typography>
        ),
        valueGetter: (row) => row.error,
      },
    ],
    [t]
  );
  return (
    <DuncitTable<WarmupMessageRow>
      tableId="communications-email-warmup-logs"
      ariaLabel={t('emailWarmup.tab.logs')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('emailWarmup.noLogs')}
      defaultSort={{ field: 'sent_at', dir: 'desc' }}
      searchPlaceholder={t('emailWarmup.searchLogs')}
    />
  );
}
