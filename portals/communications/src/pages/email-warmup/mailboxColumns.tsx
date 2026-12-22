import { useMemo } from 'react';
import { IconButton, Stack, Switch, Tooltip, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import type { DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { KIND_KEYS, STATUS_COLORS, STATUS_KEYS, healthColor, healthText, labelOf, optionsOf } from './labels';
import type { WarmupMailboxRow } from './queries';

interface Actions {
  onToggle: (row: WarmupMailboxRow, enabled: boolean) => void;
  onRemove: (row: WarmupMailboxRow) => void;
  busyId: string | null;
}

/** The Mailboxes table: who is in the pool, how warm each one is, and its on/off switch. */
export function useMailboxColumns({ onToggle, onRemove, busyId }: Actions): DuncitColumn<WarmupMailboxRow>[] {
  const { t } = useTranslation();
  return useMemo<DuncitColumn<WarmupMailboxRow>[]>(
    () => [
      {
        field: 'email',
        headerName: t('emailWarmup.col.email'),
        flex: 1,
        minWidth: 220,
        type: 'text',
        cellRenderer: (row) => (
          <Stack sx={{ minWidth: 0 }}>
            <Typography variant="body2" noWrap title={row.email}>
              {row.email}
            </Typography>
            {row.last_error ? (
              <Typography variant="caption" noWrap sx={{ color: 'error.main' }} title={row.last_error}>
                {row.last_error}
              </Typography>
            ) : null}
          </Stack>
        ),
      },
      { field: 'kind', headerName: t('emailWarmup.col.kind'), width: 110, type: 'enum', options: optionsOf(t, KIND_KEYS, ['GMAIL', 'SMTP']), valueGetter: (row) => labelOf(t, KIND_KEYS, row.kind) },
      {
        field: 'status',
        headerName: t('emailWarmup.col.status'),
        width: 150,
        type: 'enum',
        options: optionsOf(t, STATUS_KEYS),
        cellRenderer: (row) => <StatusChip size="small" status={row.status} colorMap={STATUS_COLORS} label={labelOf(t, STATUS_KEYS, row.status)} />,
        valueGetter: (row) => labelOf(t, STATUS_KEYS, row.status),
      },
      {
        field: 'health',
        headerName: t('emailWarmup.col.health'),
        width: 100,
        type: 'number',
        cellRenderer: (row) => (
          <Typography variant="body2" sx={{ color: healthColor(row.health), fontWeight: 600 }}>
            {healthText(row.health)}
          </Typography>
        ),
        valueGetter: (row) => row.health,
      },
      { field: 'day', headerName: t('emailWarmup.col.day'), width: 80, type: 'number', sortable: false, filterable: false },
      { field: 'today_quota', headerName: t('emailWarmup.col.todayQuota'), width: 110, type: 'number', sortable: false, filterable: false },
      { field: 'sent_7d', headerName: t('emailWarmup.col.sent7d'), width: 100, type: 'number', sortable: false, filterable: false },
      { field: 'spam_7d', headerName: t('emailWarmup.col.spam7d'), width: 100, type: 'number', sortable: false, filterable: false },
      { field: 'replies_7d', headerName: t('emailWarmup.col.replies7d'), width: 110, type: 'number', sortable: false, filterable: false },
      {
        field: 'enabled',
        headerName: t('emailWarmup.col.warmup'),
        width: 150,
        type: 'boolean',
        sortable: false,
        cellRenderer: (row) => (
          <Stack direction="row" sx={{ alignItems: 'center' }}>
            <Switch
              size="small"
              checked={row.enabled}
              disabled={busyId === row.id}
              onChange={(_e, checked) => onToggle(row, checked)}
              slotProps={{ input: { 'aria-label': t('emailWarmup.toggleLabel', { vars: { email: row.email } }) } }}
            />
            <Tooltip title={t('emailWarmup.remove')}>
              <IconButton size="small" aria-label={t('emailWarmup.removeLabel', { vars: { email: row.email } })} disabled={busyId === row.id} onClick={() => onRemove(row)}>
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
        ),
        valueGetter: (row) => row.enabled,
      },
    ],
    [t, onToggle, onRemove, busyId]
  );
}
