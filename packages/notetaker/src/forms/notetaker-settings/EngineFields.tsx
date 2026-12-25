import type { Control } from 'react-hook-form';
import { Grid, Stack, Typography } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import {
  NOTETAKER_LANGUAGES,
  NOTETAKER_SETTINGS_BOUNDS,
  type NotetakerSettingsFormOutput,
  type NotetakerSettingsFormValues,
  type NotetakerSettingsNumberField,
} from './notetaker-settings.types';

const NUMBER_FIELDS = Object.entries(NOTETAKER_SETTINGS_BOUNDS) as Array<[NotetakerSettingsNumberField, readonly [number, number]]>;

interface Props {
  control: Control<NotetakerSettingsFormValues, unknown, NotetakerSettingsFormOutput>;
}

/** The engine tab: the main switch, the limits every console shares, the language to fall back on and the chat line. */
export default function EngineFields({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const languages = NOTETAKER_LANGUAGES.map((value) => ({ value, label: t(`notetaker.language.${value}`) }));
  return (
    <Stack spacing={2} data-testid="notetaker-engine-fields">
      <RhfSwitch control={control} name="enabled" label={t('notetaker.tech.settings.enabled')} hint={t('notetaker.tech.settings.enabledHint')} />
      <Typography variant="subtitle2" component="h3">
        {t('notetaker.tech.settings.limits')}
      </Typography>
      <Grid container spacing={2}>
        {NUMBER_FIELDS.map(([field, [min, max]]) => (
          <Grid key={field} size={{ xs: 12, sm: 6, md: 4 }}>
            <RhfTextField
              control={control}
              name={field}
              type="number"
              required
              fullWidth
              label={t(`notetaker.tech.settings.${field}`)}
              hint={t('notetaker.validation.number', { vars: { min, max } })}
              slotProps={{ htmlInput: { min, max, step: 1, inputMode: 'numeric' } }}
            />
          </Grid>
        ))}
      </Grid>
      <RhfSelect
        control={control}
        name="default_language"
        options={languages}
        label={t('notetaker.tech.settings.default_language')}
        hint={t('notetaker.tech.settings.defaultLanguageHint')}
      />
      <RhfTextField
        control={control}
        name="consent_message"
        required
        multiline
        minRows={2}
        fullWidth
        label={t('notetaker.tech.settings.consent_message')}
        hint={t('notetaker.tech.settings.consentMessageHint')}
      />
      <RhfTextField
        control={control}
        name="silence_message"
        multiline
        minRows={2}
        fullWidth
        label={t('notetaker.tech.settings.silence_message')}
        hint={t('notetaker.tech.settings.silenceMessageHint')}
      />
      <RhfTextField control={control} name="alert_email" type="email" fullWidth label={t('notetaker.tech.settings.alert_email')} hint={t('notetaker.tech.settings.alertEmailHint')} />
    </Stack>
  );
}
