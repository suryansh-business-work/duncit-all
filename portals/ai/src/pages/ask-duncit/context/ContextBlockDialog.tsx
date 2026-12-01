import { useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import {
  AskDuncitContextBlockForm,
  askDuncitContextBlockDefaults,
  contextBlockInput,
  contextBlockValues,
  type AskDuncitContextBlockValues,
} from '../../../forms/ask-duncit-context-block';
import { CREATE_ASK_DUNCIT_CONTEXT_BLOCK, UPDATE_ASK_DUNCIT_CONTEXT_BLOCK } from '../shared/accessQueries';
import type { ContextBlock } from '../shared/accessTypes';

interface Props {
  /** null for a new one. */
  block: ContextBlock | null;
  onClose: () => void;
  onSaved: () => void;
}

const FORM_ID = 'ask-duncit-context-block';

/** Create or edit one piece of custom context; every change is on the audit trail. */
export default function ContextBlockDialog({ block, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [create, creating] = useMutation(CREATE_ASK_DUNCIT_CONTEXT_BLOCK);
  const [update, updating] = useMutation(UPDATE_ASK_DUNCIT_CONTEXT_BLOCK);
  const initialValues = useMemo(() => (block ? contextBlockValues(block) : askDuncitContextBlockDefaults), [block]);

  const submit = async (values: AskDuncitContextBlockValues) => {
    const input = contextBlockInput(values);
    try {
      if (block) await update({ variables: { id: block.id, input } });
      else await create({ variables: { input } });
      notifySuccess(t('ai.askDuncit.saved'));
      onSaved();
      onClose();
    } catch (error) {
      notifyError(parseApiError(error) || t('ai.askDuncit.saveFailed'));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" aria-labelledby="ask-duncit-context-title">
      <DialogTitle id="ask-duncit-context-title">{t(block ? 'ai.askDuncit.context.edit' : 'ai.askDuncit.context.new')}</DialogTitle>
      <DialogContent>
        <AskDuncitContextBlockForm formId={FORM_ID} initialValues={initialValues} onSubmit={submit} />
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('ai.askDuncit.cancel')}</DuncitButton>
        <DuncitButton type="submit" form={FORM_ID} variant="contained" disabled={creating.loading || updating.loading}>
          {t('ai.askDuncit.save')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
