import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, Box, LinearProgress, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog, notifyError } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import {
  CRM_CALL_WORKFLOWS,
  DELETE_CRM_CALL_WORKFLOW,
  SET_CRM_CALL_WORKFLOW_ACTIVE,
  type CallWorkflowRow,
} from '../../api/callWorkflow.gql';
import CallWorkflowsTable from './CallWorkflowsTable';

/**
 * AI Call Prompts › Dynamic Content: the call workflows the AI is offered on
 * every AI call. Each can be switched off without deleting it; deleting asks
 * first. Only CRM managers reach this page, and the server checks every read
 * and write again.
 */
export default function CallWorkflowsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [toDelete, setToDelete] = useState<CallWorkflowRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const { data, loading, error, refetch } = useQuery(CRM_CALL_WORKFLOWS, { fetchPolicy: 'cache-and-network' });
  const [setActive] = useMutation(SET_CRM_CALL_WORKFLOW_ACTIVE);
  const [remove, { loading: deleting }] = useMutation(DELETE_CRM_CALL_WORKFLOW);

  const toggle = async (row: CallWorkflowRow, active: boolean) => {
    setTogglingId(row.id);
    try {
      await setActive({ variables: { id: row.id, is_active: active } });
      await refetch();
    } catch (error_) {
      notifyError(parseApiError(error_));
    } finally {
      setTogglingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleteError(null);
    try {
      await remove({ variables: { id: toDelete.id } });
      setToDelete(null);
      await refetch();
    } catch (error_) {
      setDeleteError(parseApiError(error_));
    }
  };

  const closeDelete = () => {
    setToDelete(null);
    setDeleteError(null);
  };

  return (
    <Stack spacing={2.5}>
      <Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <AccountTreeIcon color="primary" />
          <Typography component="h1" variant="h5" sx={{ fontWeight: 800 }}>
            {t('crm.callWorkflow.nav')}
          </Typography>
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('crm.callWorkflow.intro')}
        </Typography>
      </Box>
      {loading && !data && <LinearProgress aria-label={t('crm.callWorkflow.nav')} />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      <CallWorkflowsTable
        rows={data?.crmCallWorkflows ?? []}
        togglingId={togglingId}
        onToggle={toggle}
        onEdit={(row) => navigate(`/call-workflows/${row.id}`)}
        onDelete={setToDelete}
        toolbarActions={
          <DuncitButton size="small" startIcon={<AddIcon />} variant="contained" onClick={() => navigate('/call-workflows/new')}>
            {t('crm.callWorkflow.add')}
          </DuncitButton>
        }
      />
      <ConfirmDialog
        open={!!toDelete}
        title={t('crm.callWorkflow.deleteTitle')}
        message={
          <Stack spacing={1} component="span">
            <span>{t('crm.callWorkflow.deleteMessage', { vars: { name: toDelete?.name ?? '' } })}</span>
            {deleteError && <Alert severity="error">{deleteError}</Alert>}
          </Stack>
        }
        confirmLabel={t('shell.common.delete')}
        destructive
        busyLabel={t('crm.common.working')}
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={closeDelete}
      />
    </Stack>
  );
}
