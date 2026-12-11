import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, AlertTitle, Stack, Typography } from '@mui/material';
import PauseCircleIcon from '@mui/icons-material/PauseCircle';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { publishGuardStopSchema, type PublishGuardStopFormProps, type PublishGuardStopValues } from './publish-guard-stop.types';

/**
 * The emergency stop. While publishing runs, a manager gives a reason and
 * stops it; while it is stopped everyone sees who stopped it, when and why,
 * and a manager starts it again.
 */
export default function PublishGuardStopForm({ guard, canEdit, onSubmit }: Readonly<PublishGuardStopFormProps>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const schema = useMemo(() => publishGuardStopSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<PublishGuardStopValues, unknown, PublishGuardStopValues>({
    defaultValues: { reason: '' },
    resolver: zodResolver(schema) as unknown as Resolver<PublishGuardStopValues, unknown, PublishGuardStopValues>,
  });

  if (guard.stopped) {
    const by = [guard.stopped_by_name, guard.stopped_at ? formatDateTime(guard.stopped_at) : ''].filter(Boolean).join(' · ');
    return (
      <Stack spacing={1.5} data-testid="publish-guard-stopped">
        <Alert severity="error">
          <AlertTitle>{t('marketing.socialGuard.stoppedTitle')}</AlertTitle>
          {t('marketing.socialGuard.stoppedBody', { vars: { reason: guard.stop_reason } })}
          {by && <Typography variant="body2">{t('marketing.socialGuard.stoppedBy', { vars: { by } })}</Typography>}
        </Alert>
        {canEdit && (
          <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
            <DuncitButton variant="contained" startIcon={<PlayCircleIcon />} loading={formState.isSubmitting} onClick={() => onSubmit(false, '')} data-testid="publish-guard-start">
              {t('marketing.socialGuard.start')}
            </DuncitButton>
          </Stack>
        )}
      </Stack>
    );
  }
  if (!canEdit) {
    return (
      <Alert severity="success" data-testid="publish-guard-running">
        {t('marketing.socialGuard.running')}
      </Alert>
    );
  }
  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(true, values.reason.trim()))} data-testid="publish-guard-stop-form">
      <Stack spacing={1.5}>
        <Alert severity="success">{t('marketing.socialGuard.running')}</Alert>
        <RhfTextField
          control={control}
          name="reason"
          label={t('marketing.socialGuard.reason')}
          hint={t('marketing.socialGuard.reasonHint')}
          required
          multiline
          minRows={2}
          slotProps={{ htmlInput: { 'data-testid': 'publish-guard-reason' } }}
        />
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" color="error" variant="contained" startIcon={<PauseCircleIcon />} loading={formState.isSubmitting} data-testid="publish-guard-stop">
            {t('marketing.socialGuard.stop')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
