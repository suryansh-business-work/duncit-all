import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, Grid, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog, notifySuccess } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { EmptyState, QueryGuard } from '@duncit/ui';
import { fromWaFilter, waSelection } from '@duncit/utils';
import { useWaAction } from '../../../components/wa-shared/useWaAction';
import { WA_LEAD_LISTS, type WaLeadListRow } from '../../../components/wa-shared/waOps.gql';
import { forgetSavedView, LIST_PARAM } from '../leads/useLeadsView';
import BulkSendDialog from '../send/BulkSendDialog';
import { useLeadFacets, useLeadLists } from '../useLeadFacets';
import { WA_DELETE_LIST } from '../waLeads.gql';
import ListCard from './ListCard';
import ListDialog, { type ListDraft } from './ListDialog';
import SuggestListsDialog from './SuggestListsDialog';

const KINDS = ['MANUAL', 'SMART', 'AI'] as const;

/** A saved list as the dialog edits it. Its kind and filter go back with it, or the server would drop them. */
const asDraft = (list: WaLeadListRow): ListDraft => ({
  id: list.id,
  name: list.name,
  description: list.description,
  kind: KINDS.find((kind) => kind === list.kind) ?? 'MANUAL',
  filter: list.filter ? fromWaFilter(list.filter) : null,
});

/** Every lead list: made by hand, kept from a filter, or suggested by AI. */
export default function ListsTab() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lists, loading, error } = useLeadLists();
  const { facets } = useLeadFacets();
  const [draft, setDraft] = useState<ListDraft | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [sending, setSending] = useState<WaLeadListRow | null>(null);
  const [deleting, setDeleting] = useState<WaLeadListRow | null>(null);
  const { run, saving, error: deleteError, clearError } = useWaAction('WaLeadLists');
  const [remove] = useMutation<{ waDeleteLeadList: boolean }, { id: string }>(WA_DELETE_LIST, { refetchQueries: [WA_LEAD_LISTS] });

  const open = (list: WaLeadListRow) => {
    forgetSavedView();
    navigate(`/user-leads?selectedtab=leads&${LIST_PARAM}=${list.id}`);
  };

  const confirmDelete = async (list: WaLeadListRow) => {
    const gone = await run('delete', () => remove({ variables: { id: list.id } }));
    if (gone) notifySuccess(t('crmWaLeads.lists.deleted', { vars: { name: list.name } }));
    setDeleting(null);
  };

  const add = (
    <DuncitButton variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setDraft({ kind: 'MANUAL', filter: null })}>
      {t('crmWaLeads.lists.add')}
    </DuncitButton>
  );

  return (
    <Stack spacing={2} data-testid="wa-lists-tab">
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <DuncitButton variant="outlined" size="small" startIcon={<AutoAwesomeIcon />} onClick={() => setSuggesting(true)}>
          {t('crmWaLeads.lists.suggest')}
        </DuncitButton>
        {add}
      </Stack>
      {deleteError && (
        <Alert severity="error" onClose={clearError} closeText={t('shell.common.close')}>
          {deleteError}
        </Alert>
      )}
      <QueryGuard loading={loading && lists.length === 0} error={lists.length === 0 ? error : undefined}>
        {lists.length === 0 ? (
          <EmptyState title={t('crmWaLeads.lists.emptyTitle')} body={t('crmWaLeads.lists.emptyBody')} action={add} />
        ) : (
          <Grid container spacing={2}>
            {lists.map((list) => (
              <Grid key={list.id} size={{ xs: 12, sm: 6, lg: 4 }}>
                <ListCard
                  list={list}
                  facets={facets}
                  onOpen={() => open(list)}
                  onSend={() => setSending(list)}
                  onEdit={() => setDraft(asDraft(list))}
                  onDelete={() => setDeleting(list)}
                />
              </Grid>
            ))}
          </Grid>
        )}
      </QueryGuard>
      <ListDialog draft={draft} onClose={() => setDraft(null)} />
      {suggesting && <SuggestListsDialog facets={facets} onClose={() => setSuggesting(false)} onPick={setDraft} />}
      {sending && (
        <BulkSendDialog
          open
          selection={waSelection([], true, { list_id: sending.id })}
          count={sending.leads_count}
          onClose={() => setSending(null)}
          onCreated={(id) => navigate(`/user-leads/broadcasts/${id}`)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          open
          destructive
          title={t('crmWaLeads.lists.deleteTitle', { vars: { name: deleting.name } })}
          message={t('crmWaLeads.lists.deleteBody')}
          confirmLabel={t('shell.common.delete')}
          loading={saving}
          onClose={() => setDeleting(null)}
          onConfirm={() => fireAndForget(confirmDelete(deleting), logs.portal.crm, 'WaLeadLists', 'delete')}
        />
      )}
    </Stack>
  );
}
