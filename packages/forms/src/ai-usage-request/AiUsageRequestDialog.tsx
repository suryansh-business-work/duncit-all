import { useId, useState } from 'react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import AiUsageRequestForm from './ai-usage-request.form';
import type { AiUsageRequestDialogProps } from './ai-usage-request.types';

/** "Request more AI usage", opened from the person's own AI usage page. */
export default function AiUsageRequestDialog({ t, onSubmit, onClose, errorText }: Readonly<AiUsageRequestDialogProps>) {
  const titleId = useId();
  const [sent, setSent] = useState(false);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={titleId} data-testid="ai-request-dialog">
      <DialogTitle id={titleId}>{t('aiLimits.request.title')}</DialogTitle>
      <DialogContent>
        {sent ? (
          <Alert severity="success" role="status" data-testid="ai-request-sent">
            {t('aiLimits.request.sent')}
          </Alert>
        ) : (
          <AiUsageRequestForm t={t} onSubmit={onSubmit} onCancel={onClose} onSent={() => setSent(true)} errorText={errorText} />
        )}
      </DialogContent>
      {sent && (
        <DialogActions>
          <DuncitButton onClick={onClose} data-testid="ai-request-done">
            {t('aiLimits.dialog.close')}
          </DuncitButton>
        </DialogActions>
      )}
    </Dialog>
  );
}
