import { useEffect, useMemo, type ReactNode } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, FormHelperText, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import type { SettingsView } from '../queries';
import { makeSpeechSettingsSchema, RANGES, valuesOf, type SpeechSettingsValues } from './speech-settings.types';

interface Props {
  settings: SettingsView;
  saving: boolean;
  onSubmit: (values: SpeechSettingsValues) => void;
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 2 }}>
          {title}
        </Typography>
        {children}
      </CardContent>
    </Card>
  );
}

const range = ([min, max]: readonly [number, number]) => ({ htmlInput: { min, max, inputMode: 'numeric' as const } });
const HALF = { xs: 12, sm: 6, lg: 4 } as const;

/** Engine tuning, data retention and the quality criteria's weights. */
export default function SpeechSettingsForm({ settings, saving, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeSpeechSettingsSchema(t), [t]);
  const values = useMemo(() => valuesOf(settings), [settings]);
  const { control, handleSubmit, reset, formState: { isDirty, isValid } } = useForm<SpeechSettingsValues, unknown, SpeechSettingsValues>({
    resolver: zodResolver(schema) as unknown as Resolver<SpeechSettingsValues, unknown, SpeechSettingsValues>,
    defaultValues: values,
    mode: 'all',
  });
  useEffect(() => reset(values), [values, reset]);
  const weights = useWatch({ control, name: 'weights' });
  const total = weights.reduce((sum, weight) => sum + (Number(weight) || 0), 0);

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} data-testid="speech-settings-form">
      <Stack spacing={2}>
        <Section title={t('speech.settings.engine')}>
          <Grid container spacing={2}>
            <Grid size={HALF}><RhfTextField control={control} name="beam_size" type="number" required label={t('speech.settings.beam')} hint={t('speech.settings.beamHint')} slotProps={range(RANGES.beam_size)} /></Grid>
            <Grid size={HALF}><RhfTextField control={control} name="chunk_minutes" type="number" required label={t('speech.settings.chunk')} hint={t('speech.settings.chunkHint')} slotProps={range(RANGES.chunk_minutes)} /></Grid>
            <Grid size={HALF}><RhfTextField control={control} name="idle_unload_minutes" type="number" required label={t('speech.settings.idle')} hint={t('speech.settings.idleHint')} slotProps={range(RANGES.idle_unload_minutes)} /></Grid>
            <Grid size={HALF}><RhfTextField control={control} name="cpu_pause_percent" type="number" required label={t('speech.settings.cpuPause')} hint={t('speech.settings.cpuPauseHint')} slotProps={range(RANGES.cpu_pause_percent)} /></Grid>
            <Grid size={HALF}><RhfTextField control={control} name="memory_pause_percent" type="number" required label={t('speech.settings.memoryPause')} hint={t('speech.settings.memoryPauseHint')} slotProps={range(RANGES.memory_pause_percent)} /></Grid>
            <Grid size={HALF}><RhfTextField control={control} name="languages" label={t('speech.settings.languages')} hint={t('speech.settings.languagesHint')} /></Grid>
            <Grid size={12}><RhfTextField control={control} name="vocabulary" multiline minRows={2} label={t('speech.settings.vocabulary')} hint={t('speech.settings.vocabularyHint')} /></Grid>
            <Grid size={12}><RhfSwitch control={control} name="denoise" label={t('speech.settings.denoise')} hint={t('speech.settings.denoiseHint')} /></Grid>
          </Grid>
        </Section>
        <Section title={t('speech.settings.retention')}>
          <Grid container spacing={2}>
            <Grid size={HALF}><RhfTextField control={control} name="transcript_retention_days" type="number" required label={t('speech.settings.transcriptDays')} hint={t('speech.settings.daysHint')} slotProps={range(RANGES.transcript_retention_days)} /></Grid>
            <Grid size={HALF}><RhfTextField control={control} name="job_retention_days" type="number" required label={t('speech.settings.jobDays')} hint={t('speech.settings.daysHint')} slotProps={range(RANGES.job_retention_days)} /></Grid>
            <Grid size={12}><RhfSwitch control={control} name="redact_sensitive" label={t('speech.settings.redact')} hint={t('speech.settings.redactHint')} /></Grid>
          </Grid>
        </Section>
        <Section title={t('speech.settings.criteria')}>
          <Grid container spacing={2}>
            {settings.criteria.map((row, index) => (
              <Grid key={row.key} size={HALF}>
                <RhfTextField control={control} name={`weights.${index}`} type="number" required label={t('speech.settings.weightOf', { vars: { name: row.label } })} hint={row.guidance} slotProps={range([0, 100])} />
              </Grid>
            ))}
          </Grid>
          <FormHelperText error={total !== 100} role="status">
            {t('speech.settings.criteriaTotal', { vars: { total } })}
          </FormHelperText>
        </Section>
        <Stack direction="row">
          <DuncitButton type="submit" loading={saving} disabled={!isDirty || !isValid}>
            {t('speech.settings.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
