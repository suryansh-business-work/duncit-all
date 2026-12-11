import { useEffect, useMemo, type ReactNode } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Stack } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { GST_REGISTRATION_PCT_MAX, makeGstRegistrationSchema } from '@duncit/forms/schemas';
import { DuncitButton } from '@duncit/buttons';
import { HelpTip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { GstRegistrationFormProps, GstRegistrationOutput, GstRegistrationValues } from './gst-registration.types';

/** A field with its info button beside it. */
function WithInfo({ info, label, children }: Readonly<{ info: string; label: string; children: ReactNode }>) {
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
      <Box sx={{ flex: 1 }}>{children}</Box>
      <Box sx={{ pt: 1 }}>
        <HelpTip title={info} label={label} />
      </Box>
    </Stack>
  );
}

/**
 * Duncit's GST registration: whether it charges GST at all, its GSTIN and the
 * rate. The rules are @duncit/forms `makeGstRegistrationSchema`, the server's own.
 */
export default function GstRegistrationForm({ values, busy, errorMessage, onSubmit }: Readonly<GstRegistrationFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeGstRegistrationSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<GstRegistrationValues, unknown, GstRegistrationOutput>({
    defaultValues: values,
    resolver: zodResolver(schema) as unknown as Resolver<GstRegistrationValues, unknown, GstRegistrationOutput>,
    mode: 'onBlur',
  });
  const registered = useWatch({ control, name: 'registered' });
  const pct = useWatch({ control, name: 'gst_pct' });
  const infoLabel = t('finance.gstRegistration.infoLabel');

  // A save answers with what was stored; the form re-opens on it, clean.
  useEffect(() => {
    reset(values);
  }, [values, reset]);

  let switchChange: string | null = null;
  if (registered !== values.registered) {
    switchChange = registered ? t('finance.gstRegistration.turningOn', { vars: { pct } }) : t('finance.gstRegistration.turningOff');
  }

  return (
    <form noValidate onSubmit={handleSubmit((output) => onSubmit(output))} aria-label={t('finance.gstRegistration.title')} data-testid="gst-registration-form">
      <Stack spacing={2} sx={{ mt: 2, maxWidth: 560 }}>
        {errorMessage && (
          <Alert severity="error" data-testid="gst-registration-error">
            {errorMessage}
          </Alert>
        )}
        <WithInfo info={t('finance.gstRegistration.registeredInfo')} label={infoLabel}>
          <RhfSwitch
            control={control}
            name="registered"
            label={t('finance.gstRegistration.registeredLabel')}
            hint={registered ? t('finance.gstRegistration.registeredHintOn') : t('finance.gstRegistration.registeredHintOff')}
          />
        </WithInfo>
        <WithInfo info={t('finance.gstRegistration.gstinInfo')} label={infoLabel}>
          <RhfTextField
            control={control}
            name="gstin"
            label={t('finance.gstRegistration.gstinLabel')}
            hint={t('finance.gstRegistration.gstinHint')}
            required={registered}
            slotProps={{ htmlInput: { maxLength: 15, autoCapitalize: 'characters', spellCheck: false } }}
            data-testid="gst-registration-gstin"
          />
        </WithInfo>
        <WithInfo info={t('finance.gstRegistration.rateInfo')} label={infoLabel}>
          <RhfTextField
            control={control}
            name="gst_pct"
            label={t('finance.gstRegistration.rateLabel')}
            hint={t('finance.gstRegistration.rateHint', { vars: { max: GST_REGISTRATION_PCT_MAX } })}
            type="number"
            slotProps={{ htmlInput: { min: 0, max: GST_REGISTRATION_PCT_MAX, step: 0.01, inputMode: 'decimal' } }}
            data-testid="gst-registration-rate"
          />
        </WithInfo>
        {switchChange && (
          <Alert severity="warning" data-testid="gst-registration-change">
            {switchChange}
          </Alert>
        )}
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant="contained" loading={busy} disabled={!formState.isDirty || busy} data-testid="gst-registration-save">
            {t('finance.gstRegistration.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
