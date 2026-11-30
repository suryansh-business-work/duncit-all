import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack } from '@mui/material';
import type { MutationWaSaveLeadListArgs } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import type { WaLeadFilter } from '@duncit/utils';
import { useWaAction } from '../../../components/wa-shared/useWaAction';
import { WA_LEAD_LISTS } from '../../../components/wa-shared/waOps.gql';
import { waLeadListDefaults, WaLeadListForm, type WaLeadListValues } from '../../../forms/wa-lead-list';
import { WA_SAVE_LIST } from '../waLeads.gql';

export interface ListDraft {
  /** The list being edited; a new one without it. */
  id?: string;
  name?: string;
  description?: string;
  kind: 'MANUAL' | 'SMART' | 'AI';
  /** What a saved-filter list matches; null for a manual one. */
  filter: WaLeadFilter | null;
}

interface Props {
  /** The list to name and save; the dialog is open while there is one. */
  draft: ListDraft | null;
  onClose: () => void;
  onSaved?: (id: string) => void;
}

const titleKey = (draft: ListDraft): string => {
  if (draft.id) return 'crmWaLeads.lists.editTitle';
  return draft.kind === 'MANUAL' ? 'crmWaLeads.lists.newTitle' : 'crmWaLeads.lists.saveTitle';
};

/** Names a list and saves it: a new manual one, a filter kept as a list, or changes to one. */
export default function ListDialog({ draft, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const formId = useId();
  const { run, saving, error, clearError } = useWaAction('WaLeadLists');
  const [save] = useMutation<{ waSaveLeadList: { id: string; name: string } }, MutationWaSaveLeadListArgs>(WA_SAVE_LIST, {
    refetchQueries: [WA_LEAD_LISTS],
  });

  const close = () => {
    clearError();
    onClose();
  };

  const submit = (list: ListDraft, values: WaLeadListValues) =>
    run('save', async () => {
      const { data } = await save({
        variables: { id: list.id ?? null, input: { name: values.name, description: values.description, kind: list.kind, filter: list.filter } },
      });
      notifySuccess(t('crmWaLeads.lists.saved', { vars: { name: values.name } }));
      close();
      if (data?.waSaveLeadList) onSaved?.(data.waSaveLeadList.id);
    });

  return (
    <Dialog open={draft !== null} onClose={saving ? undefined : close} fullWidth maxWidth="xs">
      {draft && (
        <>
          <DialogTitle>{t(titleKey(draft))}</DialogTitle>
          <DialogContent>
            <Stack spacing={1.5}>
              <DialogContentText>{t(draft.kind === 'MANUAL' ? 'crmWaLeads.lists.manualHint' : 'crmWaLeads.lists.smartHint')}</DialogContentText>
              {error && <Alert severity="error">{error}</Alert>}
              <WaLeadListForm
                formId={formId}
                busy={saving}
                defaultValues={{ name: draft.name ?? waLeadListDefaults.name, description: draft.description ?? waLeadListDefaults.description }}
                onSubmit={(values) => fireAndForget(submit(draft, values), logs.portal.crm, 'WaLeadLists', 'submit')}
              />
            </Stack>
          </DialogContent>
        </>
      )}
      <DialogActions>
        <DuncitButton onClick={close} disabled={saving}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" form={formId} variant="contained" loading={saving}>
          {t('shell.common.save')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
