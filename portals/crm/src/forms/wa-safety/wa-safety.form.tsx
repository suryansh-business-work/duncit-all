import { useMemo, type ReactNode } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import SwitchField from '../fields/SwitchField';
import { FooterField, KeywordsField, NumberField, TimeField } from './wa-safety.fields';
import { waSafetySchema } from './wa-safety.schema';
import type { WaSafetyFormProps, WaSafetyFormValues } from './wa-safety.types';

const GRID_SX = { display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' } } as const;

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Stack component="fieldset" spacing={1.5} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
      <Typography component="legend" variant="subtitle2" sx={{ fontWeight: 800, p: 0 }}>
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

/** Every limit on what the linked number may send. */
export default function WaSafetyForm({ initial, saving, error, onSubmit, onCancel }: Readonly<WaSafetyFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => waSafetySchema(t), [t]);
  const form = useForm<WaSafetyFormValues>({ resolver: zodResolver(schema), defaultValues: initial });

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate data-testid="wa-safety-form">
        <Stack spacing={2.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Section title={t('crmWaGen.safety.sectionHowMany')}>
            <Box sx={GRID_SX}>
              <NumberField name="daily_limit" label={t('crmWaGen.safety.dailyLimit')} />
              <NumberField name="hourly_limit" label={t('crmWaGen.safety.hourlyLimit')} />
              <NumberField name="new_contacts_daily_limit" label={t('crmWaGen.safety.newLimit')} hint={t('crmWaGen.safety.newLimitHint')} />
              <NumberField name="cooldown_days" label={t('crmWaGen.safety.cooldown')} />
            </Box>
          </Section>
          <Section title={t('crmWaGen.safety.sectionWhen')}>
            <Box sx={GRID_SX}>
              <NumberField name="min_gap_seconds" label={t('crmWaGen.safety.minGap')} hint={t('crmWaGen.safety.gapHint')} />
              <NumberField name="max_gap_seconds" label={t('crmWaGen.safety.maxGap')} />
              <TimeField name="send_from" label={t('crmWaGen.safety.sendFrom')} hint={t('crmWaGen.safety.hoursHint')} />
              <TimeField name="send_until" label={t('crmWaGen.safety.sendUntil')} />
            </Box>
          </Section>
          <Section title={t('crmWaGen.safety.sectionOptOut')}>
            <KeywordsField label={t('crmWaGen.safety.keywords')} hint={t('crmWaGen.safety.keywordsHint')} />
            <FooterField label={t('crmWaGen.safety.footer')} hint={t('crmWaGen.safety.footerHint')} />
          </Section>
          <Section title={t('crmWaGen.safety.sectionAuto')}>
            <NumberField name="max_consecutive_failures" label={t('crmWaGen.safety.maxFailures')} />
            <SwitchField name="check_numbers" label={t('crmWaGen.safety.checkNumbers')} />
            <SwitchField name="auto_pause" label={t('crmWaGen.safety.autoPause')} />
            <SwitchField name="sync_messages" label={t('crmWaGen.safety.syncMessages')} />
          </Section>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <DuncitButton onClick={onCancel} disabled={saving}>
              {t('shell.common.cancel')}
            </DuncitButton>
            <DuncitButton type="submit" variant="contained" loading={saving} data-testid="wa-safety-save">
              {t('shell.common.save')}
            </DuncitButton>
          </Stack>
        </Stack>
      </form>
    </FormProvider>
  );
}
