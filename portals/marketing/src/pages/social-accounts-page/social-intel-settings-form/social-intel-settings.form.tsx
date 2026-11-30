import { useMemo } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, TextField } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { intelFormValues, intelInput, intelSettingsSchema, type SocialIntelSettingsFormProps, type SocialIntelSettingsValues } from './social-intel-settings.types';

type Field = keyof SocialIntelSettingsValues;

/**
 * Social Intelligence › Settings: how many posts a read covers, how long it is
 * reused, Duncit's own hourly budget under Meta's limit, the engagement rate
 * that is flagged, how long an Instagram finding stays fresh, and the words
 * the content rules look for. Read-only for anyone who may not change them.
 */
export default function SocialIntelSettingsForm({ settings, canEdit, onSubmit }: Readonly<SocialIntelSettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => intelSettingsSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<SocialIntelSettingsValues, unknown, SocialIntelSettingsValues>({
    defaultValues: intelFormValues(settings),
    resolver: zodResolver(schema) as unknown as Resolver<SocialIntelSettingsValues, unknown, SocialIntelSettingsValues>,
    mode: 'onChange',
  });
  const disabled = !canEdit || formState.isSubmitting;
  const save = handleSubmit((values) => onSubmit(intelInput(values)));
  const field = (name: Field, label: string, helper: string, multiline = false) => (
    <Controller
      control={control}
      name={name}
      render={({ field: input, fieldState }) => (
        <TextField
          {...input}
          label={label}
          size="small"
          type={multiline ? 'text' : 'number'}
          multiline={multiline}
          minRows={multiline ? 2 : undefined}
          error={Boolean(fieldState.error)}
          helperText={fieldState.error?.message ?? helper}
          disabled={disabled}
          slotProps={{ htmlInput: { 'data-testid': `social-intel-setting-${name}` } }}
        />
      )}
    />
  );

  return (
    <form noValidate onSubmit={save} data-testid="social-intel-settings-form">
      <Stack spacing={2}>
        {!canEdit && (
          <Alert severity="warning" data-testid="social-intel-settings-read-only">
            {t('marketing.socialIntel.settingsReadOnly')}
          </Alert>
        )}
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          {field('media_sample', t('marketing.socialIntel.mediaSample'), t('marketing.socialIntel.mediaSampleHint'))}
          {field('cache_hours', t('marketing.socialIntel.cacheHours'), t('marketing.socialIntel.cacheHoursHint'))}
          {field('hourly_request_budget', t('marketing.socialIntel.hourlyBudget'), t('marketing.socialIntel.hourlyBudgetHint'))}
        </Stack>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          {field('anomaly_rate_pct', t('marketing.socialIntel.anomalyRate'), t('marketing.socialIntel.anomalyRateHint'))}
          {field('evidence_valid_days', t('marketing.socialIntel.evidenceDays'), t('marketing.socialIntel.evidenceDaysHint'))}
        </Stack>
        {field('booking_domains', t('marketing.socialIntel.bookingDomains'), t('marketing.socialIntel.bookingDomainsHint'), true)}
        {field('event_terms', t('marketing.socialIntel.eventTerms'), t('marketing.socialIntel.eventTermsHint'), true)}
        {canEdit && (
          <Stack direction="row">
            <DuncitButton
              type="submit"
              variant="contained"
              startIcon={<SaveIcon />}
              disabled={!formState.isDirty}
              loading={formState.isSubmitting}
              data-testid="social-intel-settings-save"
            >
              {t('marketing.socialIntel.saveSettings')}
            </DuncitButton>
          </Stack>
        )}
      </Stack>
    </form>
  );
}
