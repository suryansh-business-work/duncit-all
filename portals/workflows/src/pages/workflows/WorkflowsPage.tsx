import { useMemo, useRef, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DashboardCustomizeOutlinedIcon from '@mui/icons-material/DashboardCustomizeOutlined';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { DELETE_WORKFLOW, DUPLICATE, GENERATE, SET_STATUS, WORKFLOW, WORKFLOWS_TABLE } from '../../graphql/operations';
import type { Workflow, WorkflowRow } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import AskAiDialog from './AskAiDialog';
import CreateDialog from './CreateDialog';
import RunDialog from './RunDialog';
import TemplatesDialog from './TemplatesDialog';
import { buildWorkflowColumns, type RowActions } from './workflowColumns';

const getRowId = (row: WorkflowRow) => row.id;

/** The inputs are read when Run is pressed: the list does not carry them. */
function RunFromList({ row, onClose }: Readonly<{ row: WorkflowRow; onClose: () => void }>) {
  const { data } = useQuery<{ workflow: Workflow }>(WORKFLOW, { variables: { id: row.id }, fetchPolicy: 'network-only' });
  return data ? <RunDialog workflowId={row.id} name={row.name} inputs={data.workflow.inputs} onClose={onClose} /> : null;
}

/** Everything a row's menu does, and what the page says afterwards. */
function useRowActions(reload: () => void, onRun: (row: WorkflowRow) => void): RowActions {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { act } = useAction();
  return useMemo(() => {
    const then = async (done: Promise<unknown>) => {
      if (await done) reload();
    };
    return {
      onRun,
      onStatus: (row, status) => then(act(SET_STATUS, { id: row.id, status }, { done: t('workflows.common.saved') })),
      onDuplicate: (row) => then(act(DUPLICATE, { id: row.id }, { done: t('workflows.list.duplicated') })),
      onDelete: async (row) => {
        const sure = await confirm({ title: t('workflows.list.deleteTitle'), message: t('workflows.list.deleteMessage', { vars: { name: row.name } }), confirmLabel: t('workflows.common.delete'), destructive: true });
        if (sure) await then(act(DELETE_WORKFLOW, { id: row.id }, { done: t('workflows.list.deleted') }));
      },
    };
  }, [act, confirm, onRun, reload, t]);
}

/** Workflows: the table. A row opens its canvas. Route: /workflows */
export default function WorkflowsPage() {
  const { t, locale } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const navigate = useNavigate();
  const client = useApolloClient();
  const { act, busy } = useAction();
  const [dialog, setDialog] = useState<'create' | 'ai' | 'templates' | null>(null);
  const [running, setRunning] = useState<WorkflowRow | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const reload = useRef(() => refetchRef.current?.()).current;
  const actions = useRowActions(reload, setRunning);
  const fetchRows = useApolloTableFetch<WorkflowRow>(client, WORKFLOWS_TABLE, 'workflowsTable');
  const columns = useMemo(() => buildWorkflowColumns({ t, locale, formatDateTime, actions }), [t, locale, formatDateTime, actions]);
  const build = async (request: string) => {
    const data = await act<{ generateWorkflow: { id: string } }>(GENERATE, { request });
    if (data) await navigate(`/workflows/${data.generateWorkflow.id}`);
  };
  const close = () => setDialog(null);
  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('workflows.list.title')}
        subtitle={t('workflows.list.subtitle')}
        actions={
          <>
            <DuncitButton startIcon={<DashboardCustomizeOutlinedIcon />} onClick={() => setDialog('templates')}>
              {t('workflows.list.templates')}
            </DuncitButton>
            <DuncitButton variant="outlined" startIcon={<AutoAwesomeIcon />} onClick={() => setDialog('ai')}>
              {t('workflows.list.withAi')}
            </DuncitButton>
            <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setDialog('create')}>
              {t('workflows.list.new')}
            </DuncitButton>
          </>
        }
      />
      <DuncitTable<WorkflowRow>
        tableId="workflows-list"
        ariaLabel={t('workflows.list.tableLabel')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={(row) => navigate(`/workflows/${row.id}`)}
        refetchRef={refetchRef}
        defaultSort={{ field: 'updated_at', dir: 'desc' }}
        searchPlaceholder={t('workflows.list.search')}
        emptyText={t('workflows.list.empty')}
      />
      {dialog === 'create' ? <CreateDialog onClose={close} /> : null}
      {dialog === 'templates' ? <TemplatesDialog onClose={close} /> : null}
      {dialog === 'ai' ? <AskAiDialog title={t('workflows.create.aiTitle')} intro={t('workflows.create.aiIntro')} busy={busy} onClose={close} onSubmit={build} /> : null}
      {running ? <RunFromList row={running} onClose={() => setRunning(null)} /> : null}
    </Stack>
  );
}
