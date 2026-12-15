import { useMemo, type ReactNode } from 'react';
import { Stack, Switch, Typography } from '@mui/material';
import { DuncitTable, actionsColumn, clientTableFetch, dateColumn, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import type { CallWorkflowRow } from '../../api/callWorkflow.gql';

interface Props {
  rows: readonly CallWorkflowRow[];
  toolbarActions?: ReactNode;
  /** The workflow whose switch is being saved, so it cannot be flipped twice. */
  togglingId: string | null;
  onToggle: (row: CallWorkflowRow, active: boolean) => void;
  onEdit: (row: CallWorkflowRow) => void;
  onDelete: (row: CallWorkflowRow) => void;
}

const getRowId = (row: CallWorkflowRow) => row.id;
const searchOf = (row: CallWorkflowRow) => `${row.name} ${row.description} ${row.entry_conditions}`;

const renderName = (row: CallWorkflowRow) => (
  <Stack component="span" sx={{ lineHeight: 1.2 }}>
    <Typography variant="body2" component="span" sx={{ fontWeight: 700 }}>
      {row.name}
    </Typography>
    {row.description && (
      <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
        {row.description}
      </Typography>
    )}
  </Stack>
);

/** Dynamic Content workflows on the shared table: name, entry conditions, the active switch, last update, edit and delete. */
export default function CallWorkflowsTable({ rows, toolbarActions, togglingId, onToggle, onEdit, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<CallWorkflowRow>[]>(
    () => [
      { field: 'name', headerName: t('shell.common.name'), type: 'text', flex: 1, minWidth: 200, cellRenderer: renderName, valueGetter: (row) => row.name },
      { field: 'entry_conditions', headerName: t('crm.callWorkflow.entryConditions'), type: 'text', flex: 1.5, minWidth: 240 },
      {
        field: 'is_active',
        headerName: t('crm.common.active'),
        type: 'boolean',
        width: 110,
        valueGetter: (row) => (row.is_active ? t('shell.common.active') : t('shell.common.inactive')),
        cellRenderer: (row) => (
          <Switch
            size="small"
            checked={row.is_active}
            disabled={togglingId === row.id}
            onChange={(event) => onToggle(row, event.target.checked)}
            slotProps={{ input: { 'aria-label': t('crm.callWorkflow.activeToggle', { vars: { name: row.name } }) } }}
          />
        ),
      },
      dateColumn<CallWorkflowRow>({ field: 'updated_at', headerName: t('crm.callWorkflow.updated'), hide: false }),
      actionsColumn<CallWorkflowRow>({
        onEdit,
        onDelete,
        edit: { ariaLabel: (row) => t('crm.common.editNamed', { vars: { name: row.name } }) },
        delete: { ariaLabel: (row) => t('crm.common.deleteNamed', { vars: { name: row.name } }) },
      }),
    ],
    [onEdit, onDelete, onToggle, togglingId, t],
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, columns]);

  return (
    <DuncitTable<CallWorkflowRow>
      ariaLabel={t('crm.callWorkflow.nav')}
      tableId="crm-call-workflows"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      toolbarActions={toolbarActions}
      emptyText={t('crm.callWorkflow.empty')}
      searchPlaceholder={t('crm.callWorkflow.search')}
    />
  );
}
