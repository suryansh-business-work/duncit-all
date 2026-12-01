import { useId } from 'react';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { aiLimitUsd, aiUsd } from '@duncit/utils';
import { AiLimitDecisionForm, type DecisionInput } from '../../../forms/ai-limit-decision';
import type { LimitRequest } from '../queries';

const FORM_ID = 'ai-limit-decision';

interface Props {
  request: LimitRequest;
  onClose: () => void;
  onSubmit: (input: DecisionInput) => Promise<void>;
}

/** A request in full, and its answer. */
export default function DecideDialog({ request, onClose, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const limit = request.limit_usd === null ? t('aiLimits.state.UNLIMITED') : aiLimitUsd(request.limit_usd);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{t('ai.limits.requests.answerTitle', { vars: { name: request.user_name || request.user_email } })}</DialogTitle>
      <DialogContent>
        <Stack spacing={0.5} sx={{ pb: 1 }}>
          <Typography variant="body2">
            {t('ai.limits.requests.summary', { vars: { asked: aiLimitUsd(request.requested_usd), used: aiUsd(request.used_usd), limit, app: request.app_name } })}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {request.reason}
          </Typography>
          {request.scope !== 'USER' && (
            <Typography variant="body2" sx={{ color: 'warning.main' }}>
              {t('ai.limits.requests.shared', { vars: { key: request.key } })}
            </Typography>
          )}
        </Stack>
        <AiLimitDecisionForm formId={FORM_ID} request={request} onSubmit={onSubmit} />
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('ai.limits.cancel')}</DuncitButton>
        <DuncitButton type="submit" form={FORM_ID} variant="contained">
          {t('ai.limits.requests.send')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
