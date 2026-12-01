import { useMemo } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormHelperText, LinearProgress, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch } from '@duncit/forms';
import { formatBytes } from '@duncit/media-picker';
import type { Translate } from '../shared';
import { ACCEPT, EMPTY, LANGUAGES, makeStudioSchema, MODELS, TASKS, type StudioDraft, type StudioValues } from './studio-upload.types';

interface Props {
  maxMb: number;
  maxMinutes: number;
  /** 0 to 100 while the file is on its way; null when nothing is. */
  progress: number | null;
  onSubmit: (values: StudioValues) => void;
}

function languageLabel(language: string, t: Translate): string {
  const labels: Record<string, string> = { auto: t('speech.studio.languageAuto'), hinglish: t('speech.studio.languageHinglish'), hi: t('speech.studio.languageHi'), en: t('speech.studio.languageEn') };
  return labels[language];
}

const HALF = { xs: 12, sm: 6, lg: 4 } as const;

/** One recording and how to read it. */
export default function StudioUploadForm({ maxMb, maxMinutes, progress, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeStudioSchema(t, maxMb), [t, maxMb]);
  const { control, handleSubmit } = useForm<StudioDraft, unknown, StudioValues>({
    resolver: zodResolver(schema) as unknown as Resolver<StudioDraft, unknown, StudioValues>,
    defaultValues: EMPTY,
    mode: 'onChange',
  });
  const busy = progress !== null;
  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} data-testid="studio-form">
      <Stack spacing={2}>
        <Controller
          control={control}
          name="file"
          render={({ field, fieldState }) => (
            <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
              <DuncitButton component="label" variant="outlined" disabled={busy}>
                {t('speech.studio.choose')}
                <input hidden type="file" accept={ACCEPT} aria-label={t('speech.studio.choose')} onChange={(event) => field.onChange(event.target.files?.[0] ?? null)} />
              </DuncitButton>
              {field.value ? <Typography variant="body2">{t('speech.studio.chosen', { vars: { name: field.value.name, size: formatBytes(field.value.size) } })}</Typography> : null}
              <FormHelperText error={Boolean(fieldState.error)}>{fieldState.error?.message ?? t('speech.studio.limits', { vars: { mb: maxMb, minutes: maxMinutes } })}</FormHelperText>
            </Stack>
          )}
        />
        <Grid container spacing={2}>
          <Grid size={HALF}>
            <RhfSelect control={control} name="language" label={t('speech.studio.language')} options={LANGUAGES.map((value) => ({ value, label: languageLabel(value, t) }))} />
          </Grid>
          <Grid size={HALF}>
            <RhfSelect control={control} name="model" label={t('speech.studio.model')} options={MODELS.map((value) => ({ value, label: value || t('speech.studio.modelActive') }))} />
          </Grid>
          <Grid size={HALF}>
            <RhfSelect control={control} name="task" label={t('speech.studio.task')} options={TASKS.map((value) => ({ value, label: value === 'TRANSCRIBE' ? t('speech.studio.taskTranscribe') : t('speech.studio.taskTranslate') }))} />
          </Grid>
        </Grid>
        <RhfSwitch control={control} name="diarize" label={t('speech.studio.diarize')} />
        <RhfSwitch control={control} name="analyze" label={t('speech.studio.analyze')} />
        {progress === null ? null : <LinearProgress variant="determinate" value={progress} aria-label={t('speech.studio.uploading', { vars: { percent: Math.round(progress) } })} />}
        <Stack direction="row">
          <DuncitButton type="submit" loading={busy}>
            {t('speech.studio.start')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
