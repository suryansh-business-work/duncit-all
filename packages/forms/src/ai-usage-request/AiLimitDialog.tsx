import { useId, useState } from 'react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { aiLimitCopyKeys, aiNoticeFacts } from '@duncit/utils';
import AiUsageRequestForm from './ai-usage-request.form';
import type { AiLimitDialogProps } from './ai-usage-request.types';

type Step = 'notice' | 'form' | 'sent';

/**
 * "Your AI usage limit is reached", wherever in the app the AI call was. Says
 * what stopped it and when it starts again, and takes the request for more
 * right there.
 */
export default function AiLimitDialog({ t, notice, formatDateTime, onSubmit, onClose, onSeeUsage, errorText }: Readonly<AiLimitDialogProps>) {
  const titleId = useId();
  const [step, setStep] = useState<Step>('notice');
  const copy = aiLimitCopyKeys(notice);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={titleId} data-testid="ai-limit-dialog">
      <DialogTitle id={titleId}>{step === 'form' ? t('aiLimits.request.title') : t(copy.title)}</DialogTitle>
      <DialogContent>
        {step === 'notice' && (
          <Stack spacing={1}>
            <Typography variant="body1">{t(copy.body)}</Typography>
            {aiNoticeFacts(notice, t, formatDateTime).map((fact) => (
              <Typography key={fact} variant="body2" sx={{ color: 'text.secondary' }}>
                {fact}
              </Typography>
            ))}
          </Stack>
        )}
        {step === 'form' && (
          <AiUsageRequestForm t={t} onSubmit={onSubmit} onCancel={() => setStep('notice')} onSent={() => setStep('sent')} errorText={errorText} />
        )}
        {step === 'sent' && (
          <Alert severity="success" role="status" data-testid="ai-request-sent">
            {t('aiLimits.request.sent')}
          </Alert>
        )}
      </DialogContent>
      {step !== 'form' && (
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
          <DuncitButton onClick={onClose} data-testid="ai-limit-close">
            {t('aiLimits.dialog.close')}
          </DuncitButton>
          {onSeeUsage && (
            <DuncitButton onClick={onSeeUsage} data-testid="ai-limit-usage">
              {t('aiLimits.dialog.seeUsage')}
            </DuncitButton>
          )}
          {step === 'notice' && (
            <DuncitButton variant="contained" onClick={() => setStep('form')} data-testid="ai-limit-request">
              {t('aiLimits.dialog.request')}
            </DuncitButton>
          )}
        </DialogActions>
      )}
    </Dialog>
  );
}
