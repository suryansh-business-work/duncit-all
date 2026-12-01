import { useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useNavigate, useSearchParams } from 'react-router';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { DELETE_SCHEDULE, ENABLE_SCHEDULE, SCHEDULES_TABLE } from '../../graphql/operations';
import type { Schedule } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { buildScheduleColumns, type ScheduleActions } from './scheduleColumns';
import ScheduleDialog from './ScheduleDialog';

const getRowId = (row: Schedule) => row.id;

/** When workflows run by themselves. `?workflow=` opens a new schedule for it. Route: /scheduler */
export default function SchedulerPage() {
  const { t, locale } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const client = useApolloClient();
  const { act } = useAction();
  const [params, setParams] = useSearchParams();
  const workflowId = params.get('workflow') ?? '';
  const [editing, setEditing] = useState<Schedule | 'new' | null>(workflowId ? 'new' : null);
  const refetchRef = useRef<(() => void) | null>(null);
  const fetchRows = useApolloTableFetch<Schedule>(client, SCHEDULES_TABLE, 'workflowSchedulesTable');
  const actions = useMemo<ScheduleActions>(() => {
    const then = async (done: Promise<unknown>) => {
      if (await done) refetchRef.current?.();
    };
    return {
      onEdit: setEditing,
      onToggle: (row) => then(act(ENABLE_SCHEDULE, { id: row.id, enabled: !row.enabled }, { done: t('workflows.schedule.saved') })),
      onLastRun: (row) => navigate(`/runs/${row.last_run_id}`),
      onDelete: async (row) => {
        const sure = await confirm({ title: t('workflows.schedule.deleteTitle'), message: t('workflows.schedule.deleteMessage'), confirmLabel: t('workflows.common.delete'), destructive: true });
        if (sure) await then(act(DELETE_SCHEDULE, { id: row.id }, { done: t('workflows.schedule.deleted') }));
      },
    };
  }, [act, confirm, navigate, t]);
  const columns = useMemo(() => buildScheduleColumns({ t, locale, formatDateTime, actions }), [t, locale, formatDateTime, actions]);
  const close = () => {
    setEditing(null);
    if (workflowId) setParams({}, { replace: true });
  };
  const saved = () => {
    close();
    refetchRef.current?.();
  };
  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('workflows.schedule.title')}
        subtitle={t('workflows.schedule.subtitle')}
        actions={
          <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>
            {t('workflows.schedule.new')}
          </DuncitButton>
        }
      />
      <DuncitTable<Schedule>
        tableId="workflows-schedules"
        ariaLabel={t('workflows.schedule.tableLabel')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setEditing}
        refetchRef={refetchRef}
        defaultSort={{ field: 'next_run_at', dir: 'asc' }}
        searchPlaceholder={t('workflows.schedule.search')}
        emptyText={t('workflows.schedule.empty')}
      />
      {editing ? <ScheduleDialog schedule={editing === 'new' ? null : editing} workflowId={workflowId} onClose={close} onSaved={saved} /> : null}
    </Stack>
  );
}
