import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Divider, Grid, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import SourceRows from './SourceRows';
import {
  NOTETAKER_LANGUAGES,
  NOTETAKER_SETTINGS_BOUNDS,
  makeNotetakerSettingsSchema,
  toNotetakerSettingsValues,
  type NotetakerSettingsFormOutput,
  type NotetakerSettingsFormProps,
  type NotetakerSettingsFormValues,
  type NotetakerSettingsNumberField,
} from './notetaker-settings.types';

const NUMBER_FIELDS = Object.entries(NOTETAKER_SETTINGS_BOUNDS) as Array<[NotetakerSettingsNumberField, readonly [number, number]]>;

/** Tech › Notetaker settings: the engine switch, each console's switch and bot name, the limits and the consent line. */
export default function NotetakerSettingsForm({ settings, submitting, onSubmit }: Readonly<NotetakerSettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeNotetakerSettingsSchema(t), [t]);
  const values = useMemo(() => toNotetakerSettingsValues(settings), [settings]);
  const { control, handleSubmit, reset } = useForm<NotetakerSettingsFormValues, unknown, NotetakerSettingsFormOutput>({
    defaultValues: values,
    resolver: zodResolver(schema) as unknown as Resolver<NotetakerSettingsFormValues, unknown, NotetakerSettingsFormOutput>,
  });
  useEffect(() => reset(values), [values, reset]);
  const languages = useMemo(() => NOTETAKER_LANGUAGES.map((value) => ({ value, label: t(`notetaker.language.${value}`) })), [t]);

  return (
    <Stack component="form" noValidate spacing={2} onSubmit={handleSubmit((input) => onSubmit(input))} data-testid="notetaker-settings-form">
      <RhfSwitch control={control} name="enabled" label={t('notetaker.tech.settings.enabled')} hint={t('notetaker.tech.settings.enabledHint')} />
      <Divider />
      <SourceRows control={control} sources={values.sources} />
      <Divider />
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
      <RhfSelect control={control} name="default_language" options={languages} label={t('notetaker.tech.settings.default_language')} />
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
      <div>
        <DuncitButton type="submit" variant="contained" loading={submitting} disabled={submitting}>
          {t('notetaker.tech.settings.save')}
        </DuncitButton>
      </div>
    </Stack>
  );
}
