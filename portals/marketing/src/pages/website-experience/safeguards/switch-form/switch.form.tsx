import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, DialogActions, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { switchSchema, type SwitchFormProps, type SwitchFormValues } from './switch.types';

/** Why the emergency switch is pressed: it is written into the activity log. */
export default function SwitchForm({ turnsOn, busy, errorMessage, onSubmit, onCancel }: Readonly<SwitchFormProps>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(switchSchema(t)), [t]);
  const { control, handleSubmit } = useForm<SwitchFormValues>({ defaultValues: { reason: '' }, resolver, mode: 'onTouched' });

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} aria-label={t('marketing.websiteExperience.safety.switchForm')}>
      <Stack spacing={2}>
        <Typography variant="body2">{t(turnsOn ? 'marketing.websiteExperience.safety.onText' : 'marketing.websiteExperience.safety.offText')}</Typography>
        <RhfTextField control={control} name="reason" required multiline minRows={2} label={t('marketing.websiteExperience.safety.reason')} disabled={busy} />
        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
      </Stack>
      <DialogActions sx={{ px: 0, pb: 0 }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" color={turnsOn ? 'primary' : 'error'} loading={busy}>
          {t(turnsOn ? 'marketing.websiteExperience.safety.turnOn' : 'marketing.websiteExperience.safety.turnOff')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
