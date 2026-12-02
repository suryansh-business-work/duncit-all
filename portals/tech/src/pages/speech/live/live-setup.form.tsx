import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect } from '@duncit/forms';
import type { ModelView } from '../queries';
import { languageLabel } from '../shared';
import { LANGUAGES } from '../studio/studio-upload.types';
import { makeLiveSchema, type LiveValues } from './live-setup.types';

interface Props {
  /** The downloaded models. */
  models: readonly ModelView[];
  listening: boolean;
  /** Whether a test has been run already. */
  again: boolean;
  onStart: (values: LiveValues) => Promise<unknown>;
  onStop: () => void;
}

const HALF = { xs: 12, md: 6 } as const;

/** Which model listens, and in which language. One at a time, so the machine is its own. */
export default function LiveSetupForm({ models, listening, again, onStart, onStop }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeLiveSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<LiveValues>({
    resolver: zodResolver(schema),
    defaultValues: { model: (models.find((model) => model.active) ?? models[0])?.name ?? '', language: 'auto' },
    mode: 'onChange',
  });
  const options = models.map(({ name, active }) => ({ value: name, label: active ? t('speech.live.modelOption', { vars: { name } }) : name }));
  return (
    <form noValidate onSubmit={handleSubmit(onStart)} data-testid="live-form">
      <Stack spacing={2}>
        <Grid container spacing={2}>
          <Grid size={HALF}>
            <RhfSelect control={control} name="model" label={t('speech.live.model')} hint={t('speech.live.modelHint')} options={options} disabled={listening} />
          </Grid>
          <Grid size={HALF}>
            <RhfSelect control={control} name="language" label={t('speech.live.language')} options={LANGUAGES.map((value) => ({ value, label: languageLabel(value, t) }))} disabled={listening} />
          </Grid>
        </Grid>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          {listening ? (
            <DuncitButton type="button" color="error" onClick={onStop}>
              {t('speech.live.stop')}
            </DuncitButton>
          ) : (
            <DuncitButton type="submit" loading={formState.isSubmitting}>
              {again ? t('speech.live.again') : t('speech.live.start')}
            </DuncitButton>
          )}
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('speech.live.speedHint')}
          </Typography>
        </Stack>
      </Stack>
    </form>
  );
}
