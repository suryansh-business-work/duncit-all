import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack } from '@mui/material';
import type { MutationWaBulkUpdateLeadsArgs } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import type { RhfSelectOption } from '@duncit/forms';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import type { WaSelection } from '@duncit/utils';
import { useWaAction } from '../../../components/wa-shared/useWaAction';
import { toWaBulkUpdate, WaBulkEditForm, type WaBulkEditValues } from '../../../forms/wa-bulk-edit';
import type { WaLeadSuggestions } from '../../../forms/wa-lead-edit';
import { WA_BULK_UPDATE } from '../waLeads.gql';

interface Props {
  open: boolean;
  selection: WaSelection;
  count: number;
  lists: RhfSelectOption[];
  suggestions: WaLeadSuggestions;
  onClose: () => void;
  onSaved: () => void;
}

/** Changes the same things on every picked lead. */
export default function BulkEditDialog({ open, selection, count, lists, suggestions, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const formId = useId();
  const { run, saving, error, clearError } = useWaAction('WaLeadsBulkEdit');
  const [update] = useMutation<{ waBulkUpdateLeads: number }, MutationWaBulkUpdateLeadsArgs>(WA_BULK_UPDATE);

  const close = () => {
    clearError();
    onClose();
  };

  const submit = (values: WaBulkEditValues) =>
    run('save', async () => {
      const { data } = await update({ variables: { input: { selection, ...toWaBulkUpdate(values) } } });
      notifySuccess(t('crmWaLeads.bulk.changed', { count: data?.waBulkUpdateLeads ?? 0 }));
      onSaved();
      close();
    });

  return (
    <Dialog open={open} onClose={saving ? undefined : close} fullWidth maxWidth="md">
      <DialogTitle>{t('crmWaLeads.bulk.editTitle', { count })}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          <DialogContentText>{t('crmWaLeads.bulk.editHint')}</DialogContentText>
          {error && <Alert severity="error">{error}</Alert>}
          <WaBulkEditForm
            formId={formId}
            lists={lists}
            suggestions={suggestions}
            busy={saving}
            onSubmit={(values) => fireAndForget(submit(values), logs.portal.crm, 'WaLeadsBulkEdit', 'submit')}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={close} disabled={saving}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" form={formId} variant="contained" loading={saving}>
          {t('crmWaLeads.bulk.apply', { count })}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
