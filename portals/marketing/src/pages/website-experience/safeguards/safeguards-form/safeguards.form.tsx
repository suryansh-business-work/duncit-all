import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, DialogActions, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { SAFEGUARD_LIMITS, safeguardsSchema, toSafeguardsInput, toSafeguardsValues, type SafeguardsFormProps, type SafeguardsFormValues } from './safeguards.types';

const numberInput = ([min, max]: readonly [number, number]) => ({ htmlInput: { min, max, inputMode: 'numeric' as const } });

/** How often a visitor may be interrupted, on every website and by both systems. */
export default function SafeguardsForm({ settings, busy, errorMessage, onSubmit, onCancel }: Readonly<SafeguardsFormProps>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(safeguardsSchema(t)), [t]);
  const { control, handleSubmit } = useForm<SafeguardsFormValues>({ defaultValues: toSafeguardsValues(settings), resolver, mode: 'onTouched' });

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(toSafeguardsInput(values)))} aria-label={t('marketing.websiteExperience.safety.safeguards')}>
      <Stack spacing={2}>
        <Typography variant="body2">{t('marketing.websiteExperience.safety.safeguardsText')}</Typography>
        <RhfTextField control={control} name="cooldown_seconds" type="number" required label={t('marketing.websiteExperience.safety.cooldown')} hint={t('marketing.websiteExperience.safety.cooldownHint')} disabled={busy} slotProps={numberInput(SAFEGUARD_LIMITS.cooldown_seconds)} />
        <RhfTextField control={control} name="max_intrusive" type="number" required label={t('marketing.websiteExperience.safety.maxIntrusive')} hint={t('marketing.websiteExperience.safety.maxIntrusiveHint')} disabled={busy} slotProps={numberInput(SAFEGUARD_LIMITS.max_intrusive)} />
        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
      </Stack>
      <DialogActions sx={{ px: 0, pb: 0 }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy}>
          {t('shell.common.save')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
