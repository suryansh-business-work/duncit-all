import { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, TextField } from '@mui/material';
import type { MutationWaAiWriteMessageArgs, WaAiMessage } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { WA_FORM_LIMITS, type WaAiMessageValues } from '@duncit/forms/schemas';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { WA_AI_WRITE_MESSAGE } from '../waOps.gql';
import WaAiWriteForm from './wa-ai-write.form';

interface Props {
  open: boolean;
  /** The lead to write to personally; without it the text keeps its placeholders. */
  leadId?: string;
  onClose: () => void;
  onUse: (text: string) => void;
}

/** AI drafts a message from a goal; the person edits it and takes it into the composer. */
export default function WaAiWriteDialog({ open, leadId, onClose, onUse }: Readonly<Props>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [write, { loading }] = useMutation<{ waAiWriteMessage: WaAiMessage }, MutationWaAiWriteMessageArgs>(WA_AI_WRITE_MESSAGE);

  // A draft belongs to one opening of the dialog.
  useEffect(() => {
    if (open) return;
    setDraft('');
    setError(null);
  }, [open]);

  const ask = async (values: WaAiMessageValues) => {
    setError(null);
    try {
      const { data } = await write({
        variables: { input: { goal: values.goal, tone: values.tone || null, language: values.language || null, lead_id: leadId ?? null } },
      });
      setDraft(data?.waAiWriteMessage.text ?? '');
    } catch (err) {
      logs.portal.crm.error('WaAiWriteDialog', 'write', { error: err });
      setError(parseApiError(err, t('crmWaGen.ai.failed')));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="wa-ai-write-title">
      <DialogTitle id="wa-ai-write-title">{t('crmWaGen.ai.title')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <DialogContentText>{t('crmWaGen.ai.intro')}</DialogContentText>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <WaAiWriteForm
            busy={loading}
            again={draft !== ''}
            onSubmit={(values) => fireAndForget(ask(values), logs.portal.crm, 'WaAiWriteDialog', 'ask')}
          />
          {draft === '' ? null : (
            <TextField
              fullWidth
              multiline
              minRows={4}
              label={t('crmWaGen.ai.result')}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              slotProps={{ htmlInput: { maxLength: WA_FORM_LIMITS.text, 'data-testid': 'wa-ai-result' } }}
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
        <DuncitButton variant="contained" disabled={draft.trim() === '' || loading} onClick={() => onUse(draft.trim())}>
          {t('crmWaGen.ai.use')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
