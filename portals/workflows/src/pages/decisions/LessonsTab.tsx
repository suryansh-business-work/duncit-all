import { useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { dateColumn, DuncitTable, EM_DASH, rowMenuColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { DELETE_LESSON, LESSONS_TABLE } from '../../graphql/operations';
import { formatCount } from '../../lib/format';
import type { Lesson } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import LessonDialog from './LessonDialog';

const getRowId = (row: Lesson) => row.id;

function useColumns(onEdit: (row: Lesson) => void, onDelete: (row: Lesson) => void): DuncitColumn<Lesson>[] {
  const { t, locale } = useTranslation();
  return useMemo(
    () => [
      { field: 'text', headerName: t('workflows.decisions.colLesson'), type: 'text', flex: 1, minWidth: 300, filterable: false },
      { field: 'workflow_name', headerName: t('workflows.decisions.colWorkflow'), type: 'text', width: 200, sortable: false, filterable: false, valueGetter: (row) => row.workflow_name || t('workflows.common.everyWorkflow') },
      { field: 'active', headerName: t('workflows.decisions.colActive'), type: 'boolean', width: 100, valueGetter: (row) => t(row.active ? 'workflows.common.yes' : 'workflows.common.no') },
      { field: 'used_count', headerName: t('workflows.decisions.colUsed'), type: 'number', width: 120, valueGetter: (row) => formatCount(row.used_count, locale) },
      { field: 'created_by_name', headerName: t('workflows.decisions.colFrom'), type: 'text', width: 160, sortable: false, filterable: false, valueGetter: (row) => row.created_by_name || EM_DASH },
      dateColumn<Lesson>({ field: 'updated_at', headerName: t('workflows.list.colUpdated'), hide: false, filterable: false }),
      rowMenuColumn<Lesson>({
        items: (row) => [
          { key: 'edit', label: t('workflows.decisions.editLesson'), icon: <EditOutlinedIcon fontSize="small" />, onClick: () => onEdit(row) },
          { key: 'delete', label: t('workflows.common.delete'), icon: <DeleteOutlinedIcon fontSize="small" />, onClick: () => onDelete(row), destructive: true },
        ],
      }),
    ],
    [t, locale, onEdit, onDelete]
  );
}

/** What AI is told before it decides. Written here, or when a decision is marked wrong. */
export default function LessonsTab() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();
  const { act } = useAction();
  const [editing, setEditing] = useState<Lesson | 'new' | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const fetchRows = useApolloTableFetch<Lesson>(client, LESSONS_TABLE, 'workflowLessonsTable');
  const remove = useMemo(
    () => async (row: Lesson) => {
      const sure = await confirm({ title: t('workflows.decisions.deleteLessonTitle'), message: t('workflows.decisions.deleteLessonMessage'), confirmLabel: t('workflows.common.delete'), destructive: true });
      if (sure && (await act(DELETE_LESSON, { id: row.id }, { done: t('workflows.decisions.lessonDeleted') }))) refetchRef.current?.();
    },
    [act, confirm, t]
  );
  const columns = useColumns(setEditing, remove);
  const saved = () => {
    setEditing(null);
    refetchRef.current?.();
  };
  return (
    <Stack spacing={1.5}>
      <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')} sx={{ alignSelf: 'flex-end' }}>
        {t('workflows.decisions.newLesson')}
      </DuncitButton>
      <DuncitTable<Lesson>
        tableId="workflows-lessons"
        ariaLabel={t('workflows.decisions.lessonsLabel')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setEditing}
        refetchRef={refetchRef}
        defaultSort={{ field: 'updated_at', dir: 'desc' }}
        searchPlaceholder={t('workflows.decisions.lessonsSearch')}
        emptyText={t('workflows.decisions.lessonsEmpty')}
      />
      {editing ? <LessonDialog lesson={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={saved} /> : null}
    </Stack>
  );
}
