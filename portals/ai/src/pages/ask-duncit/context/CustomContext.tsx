import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Chip, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitTable, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { roleLabelKey } from '@duncit/utils';
import { ASK_DUNCIT_CONTEXT_BLOCKS_TABLE, DELETE_ASK_DUNCIT_CONTEXT_BLOCK } from '../shared/accessQueries';
import type { ContextBlock } from '../shared/accessTypes';
import { useDeleteRow } from '../shared/useDeleteRow';
import ContextBlockDialog from './ContextBlockDialog';

/** The team's own context: what to tell the assistant, for whom, where and when. */
export default function CustomContext() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const fetchRows = useApolloTableFetch<ContextBlock>(client, ASK_DUNCIT_CONTEXT_BLOCKS_TABLE, 'askDuncitContextBlocksTable');
  const [editing, setEditing] = useState<ContextBlock | 'new' | null>(null);

  const reload = useCallback(() => refetchRef.current?.(), []);
  const onDelete = useDeleteRow(DELETE_ASK_DUNCIT_CONTEXT_BLOCK, t('ai.askDuncit.context.deleteTitle'), reload);

  const columns = useMemo<DuncitColumn<ContextBlock>[]>(() => {
    const audience = (row: ContextBlock) => {
      const roles = row.audience_roles.length ? row.audience_roles.map((role) => t(roleLabelKey(role))).join(', ') : t('ai.askDuncit.context.everyRole');
      return [roles, row.user_ids.length ? `${t('ai.askDuncit.context.people')}: ${row.user_ids.length}` : '', row.surfaces.join(', '), row.entity_types.join(', ')].filter(Boolean).join(' · ');
    };
    const when = (row: ContextBlock) => {
      const ends = [row.starts_at, row.ends_at].map((value) => (value ? formatDateTime(value) : '…'));
      return row.starts_at || row.ends_at ? ends.join(' – ') : t('ai.askDuncit.context.always');
    };
    return [
      {
        field: 'title',
        type: 'text',
        headerName: t('ai.askDuncit.context.blockTitle'),
        flex: 1,
        minWidth: 260,
        filterable: false,
        valueGetter: (row) => row.title,
        cellRenderer: (row) => (
          <Stack>
            <Typography variant="body2" noWrap>
              {row.title}
            </Typography>
            <Typography variant="caption" noWrap title={row.body} sx={{ color: 'text.secondary' }}>
              {row.body}
            </Typography>
          </Stack>
        ),
      },
      {
        field: 'enabled',
        type: 'boolean',
        headerName: t('ai.askDuncit.col.status'),
        width: 100,
        sortable: false,
        valueGetter: (row) => row.enabled,
        cellRenderer: (row) => <Chip size="small" color={row.enabled ? 'success' : 'default'} label={t(row.enabled ? 'ai.askDuncit.context.enabled' : 'ai.askDuncit.context.previewOff')} />,
      },
      { field: 'priority', type: 'number', headerName: t('ai.askDuncit.context.priority'), width: 100, filterable: false, valueGetter: (row) => row.priority },
      { field: 'audience', type: 'text', headerName: t('ai.askDuncit.context.roles'), width: 240, sortable: false, filterable: false, valueGetter: audience },
      { field: 'when', type: 'text', headerName: t('ai.askDuncit.context.when'), width: 240, sortable: false, filterable: false, valueGetter: when },
      { field: 'used', type: 'number', headerName: t('ai.askDuncit.context.used'), width: 100, filterable: false, valueGetter: (row) => row.used },
      dateColumn<ContextBlock>({ field: 'updated_at', headerName: t('ai.askDuncit.col.updated'), width: 165 }),
      {
        field: 'actions',
        type: 'actions',
        headerName: '',
        width: 60,
        sortable: false,
        filterable: false,
        cellRenderer: (row) => (
          <DuncitIconButton size="small" aria-label={`${t('ai.askDuncit.delete')}: ${row.title}`} onClick={(e) => { e.stopPropagation(); onDelete(row).catch(() => undefined); }}>
            <DeleteOutlineIcon fontSize="small" />
          </DuncitIconButton>
        ),
      },
    ];
  }, [t, formatDateTime, onDelete]);
  const getRowId = useCallback((row: ContextBlock) => row.id, []);

  return (
    <Stack sx={{ gap: 2 }}>
      <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')} sx={{ alignSelf: 'flex-start' }}>
        {t('ai.askDuncit.context.new')}
      </DuncitButton>
      <DuncitTable
        tableId="ai.askDuncit.contextBlocks"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        refetchRef={refetchRef}
        onRowClick={setEditing}
        defaultSort={{ field: 'priority', dir: 'desc' }}
        emptyText={t('ai.askDuncit.context.empty')}
      />
      {editing && <ContextBlockDialog block={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </Stack>
  );
}
