import { Alert, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { OPT_OUT_REASONS, optOutReasonLabels } from '@duncit/utils';
import type { OptOutReasonState } from './useOptOutReason';

/**
 * "Why are you stopping these?" — shown under an opt-out that is already saved.
 * One tap answers it; Skip puts it away. Native twin:
 * components/comm-preference/OptOutReasonCard.
 */
export default function OptOutReasonCard({ state }: Readonly<{ state: OptOutReasonState }>) {
  const { t } = useTranslation();
  if (state.step === 'hidden') return null;
  if (state.step === 'thanked') {
    return (
      <Alert severity="success" data-testid="opt-out-reason-thanks">
        {t('mailPreference.reason.thanks')}
      </Alert>
    );
  }
  const labels = optOutReasonLabels(t);
  return (
    <Card data-testid="opt-out-reason">
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        <Typography component="h2" sx={{ fontSize: '1.05rem', fontWeight: 600 }}>
          {t('mailPreference.reason.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
          {t('mailPreference.reason.hint')}
        </Typography>
        {state.failed && (
          <Alert severity="error" sx={{ mb: 1.5 }} data-testid="opt-out-reason-failed">
            {t('mailPreference.saveFailed')}
          </Alert>
        )}
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
          {OPT_OUT_REASONS.map((reason) => (
            <Chip
              key={reason}
              label={labels[reason]}
              disabled={state.busy}
              onClick={() => {
                state.pick(reason);
              }}
              data-testid={`opt-out-reason-${reason}`}
            />
          ))}
        </Stack>
        <DuncitButton size="small" sx={{ mt: 1 }} disabled={state.busy} onClick={state.skip} data-testid="opt-out-reason-skip">
          {t('mailPreference.reason.skip')}
        </DuncitButton>
      </CardContent>
    </Card>
  );
}
