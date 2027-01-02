import { useMemo } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Checkbox, FormControlLabel, FormHelperText, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { NumberField, TimeField } from './fields';
import { WARMUP_LANGUAGES, makeWarmupSettingsSchema, type WarmupSettingsValues } from './warmup-settings.types';

interface Props {
  initial: WarmupSettingsValues;
  busy: boolean;
  onSubmit: (values: WarmupSettingsValues) => void;
}

const zones = (): string[] => Intl.supportedValuesOf('timeZone');

/** The warm-up schedule: how fast each mailbox ramps up, when it sends, how it answers and when it stops itself. */
export default function WarmupSettingsForm({ initial, busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const timeZones = useMemo(zones, []);
  const { control, handleSubmit } = useForm<WarmupSettingsValues, unknown, WarmupSettingsValues>({
    defaultValues: initial,
    resolver: zodResolver(makeWarmupSettingsSchema(t)) as unknown as Resolver<WarmupSettingsValues, unknown, WarmupSettingsValues>,
    mode: 'onChange',
  });
  const n = (name: 'start_per_day' | 'ramp_per_day' | 'max_per_day' | 'reply_rate' | 'pause_failure_rate') => (
    <NumberField control={control} name={name} label={t(`emailWarmup.settings.${name}`)} hint={t(`emailWarmup.settings.${name}Hint`)} />
  );

  return (
    <Stack component="form" noValidate spacing={3} onSubmit={handleSubmit(onSubmit)} data-testid="warmup-settings-form">
      <Typography variant="subtitle1">{t('emailWarmup.settings.rampHeading')}</Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        {n('start_per_day')}
        {n('ramp_per_day')}
        {n('max_per_day')}
      </Stack>
      <Typography variant="subtitle1">{t('emailWarmup.settings.windowHeading')}</Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <TimeField control={control} name="window_start" label={t('emailWarmup.settings.window_start')} hint={t('emailWarmup.settings.window_startHint')} />
        <TimeField control={control} name="window_end" label={t('emailWarmup.settings.window_end')} hint={t('emailWarmup.settings.window_endHint')} />
        <Controller
          control={control}
          name="timezone"
          render={({ field, fieldState }) => (
            <TextField {...field} select label={t('emailWarmup.settings.timezone')} error={!!fieldState.error} helperText={fieldState.error?.message ?? t('emailWarmup.settings.timezoneHint')} sx={{ flex: 1, minWidth: 180 }} slotProps={{ htmlInput: { 'data-testid': 'warmup-timezone' } }}>
              {timeZones.map((zone) => (
                <MenuItem key={zone} value={zone}>
                  {zone}
                </MenuItem>
              ))}
            </TextField>
          )}
        />
      </Stack>
      <Controller
        control={control}
        name="weekdays_only"
        render={({ field }) => (
          <Stack>
            <FormControlLabel control={<Switch checked={field.value} onChange={(_e, checked) => field.onChange(checked)} slotProps={{ input: { 'aria-describedby': 'warmup-weekdays-hint' } }} />} label={t('emailWarmup.settings.weekdays_only')} />
            <FormHelperText id="warmup-weekdays-hint">{t('emailWarmup.settings.weekdays_onlyHint')}</FormHelperText>
          </Stack>
        )}
      />
      <Typography variant="subtitle1">{t('emailWarmup.settings.behaviourHeading')}</Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        {n('reply_rate')}
        {n('pause_failure_rate')}
        <Controller
          control={control}
          name="label_name"
          render={({ field, fieldState }) => (
            <TextField {...field} label={t('emailWarmup.settings.label_name')} error={!!fieldState.error} helperText={fieldState.error?.message ?? t('emailWarmup.settings.label_nameHint')} sx={{ flex: 1, minWidth: 180 }} slotProps={{ htmlInput: { 'data-testid': 'warmup-label' } }} />
          )}
        />
      </Stack>
      <Controller
        control={control}
        name="languages"
        render={({ field, fieldState }) => (
          <Stack>
            <Typography variant="body2">{t('emailWarmup.settings.languages')}</Typography>
            <FormHelperText>{t('emailWarmup.settings.languagesHint')}</FormHelperText>
            <Stack direction="row" spacing={1}>
              {WARMUP_LANGUAGES.map((lang) => (
                <FormControlLabel
                  key={lang}
                  label={t(`emailWarmup.language.${lang}`)}
                  control={
                    <Checkbox
                      checked={field.value.includes(lang)}
                      onChange={(_e, checked) => field.onChange(checked ? [...field.value, lang] : field.value.filter((l) => l !== lang))}
                    />
                  }
                />
              ))}
            </Stack>
            {fieldState.error ? (
              <Typography variant="caption" role="alert" sx={{ color: 'error.main' }}>
                {fieldState.error.message}
              </Typography>
            ) : null}
          </Stack>
        )}
      />
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="warmup-settings-save">
          {t('emailWarmup.settings.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
