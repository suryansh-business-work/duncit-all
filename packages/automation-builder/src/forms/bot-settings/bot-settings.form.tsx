import { useEffect, useMemo } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Checkbox, Chip, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import { numberLabel } from '../../bot/number-label';
import { MAX_TAKEOVER_HOURS } from '../../limits';
import { buildBotSettingsSchema, type BotSettingsFormProps, type BotSettingsFormValues } from './bot-settings.types';

/** The keys with one switched on (a checkbox only turns on what was off) or off. */
const toggled = (keys: readonly string[], key: string, on: boolean): string[] =>
  on ? [...keys, key] : keys.filter((value) => value !== key);

export default function BotSettingsForm({ defaultValues, numbers, showTakeover, submitting, onSubmit }: Readonly<BotSettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildBotSettingsSchema(t), [t]);
  const { control, handleSubmit, reset, watch, formState } = useForm<BotSettingsFormValues, unknown, BotSettingsFormValues>({
    defaultValues,
    resolver: zodResolver(schema) as unknown as Resolver<BotSettingsFormValues, unknown, BotSettingsFormValues>,
    mode: 'onChange',
  });

  // A save elsewhere (the canvas's own Save) may bring the settings back changed.
  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  const testMode = watch('test_mode');

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="automation-bot-form">
      <Stack spacing={2}>
        <Controller
          control={control}
          name="numbers"
          render={({ field, fieldState }) => (
            <FormControl component="fieldset" error={!!fieldState.error}>
              <FormLabel component="legend">{t('ai.automation.bot.numbers')}</FormLabel>
              <FormHelperText sx={{ mx: 0 }}>{fieldState.error?.message ?? t('ai.automation.bot.numbersHint')}</FormHelperText>
              {numbers.length === 0 && (
                <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
                  {t('ai.automation.bot.noNumbers')}
                </Typography>
              )}
              <FormGroup>
                {numbers.map((number) => (
                  <Stack key={number.key} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <FormControlLabel
                      sx={{ flex: 1, mr: 0 }}
                      label={numberLabel(number, t)}
                      control={
                        <Checkbox
                          checked={field.value.includes(number.key)}
                          onChange={(_event, checked) => field.onChange(toggled(field.value, number.key, checked))}
                        />
                      }
                    />
                    <Chip
                      size="small"
                      variant="outlined"
                      color={number.ready ? 'success' : 'default'}
                      label={number.ready ? t('ai.automation.bot.ready') : t('ai.automation.bot.notReady')}
                    />
                  </Stack>
                ))}
              </FormGroup>
            </FormControl>
          )}
        />
        <RhfSwitch control={control} name="test_mode" label={t('ai.automation.bot.testMode')} hint={t('ai.automation.bot.testModeHint')} />
        {/* Stays open while it holds a mistake, so turning test mode off never hides why Save is off. */}
        {(testMode || formState.errors.test_numbers_text) && (
          <RhfTextField
            control={control}
            name="test_numbers_text"
            label={t('ai.automation.bot.testNumbers')}
            hint={t('ai.automation.bot.testNumbersHint')}
            size="small"
            multiline
            minRows={3}
            slotProps={{ htmlInput: { 'data-testid': 'automation-bot-test-numbers' } }}
          />
        )}
        {showTakeover && (
          <RhfTextField
            control={control}
            name="takeover_hours"
            type="number"
            label={t('ai.automation.bot.takeover')}
            hint={t('ai.automation.bot.takeoverHint', { vars: { max: MAX_TAKEOVER_HOURS } })}
            size="small"
            slotProps={{ htmlInput: { min: 0, max: MAX_TAKEOVER_HOURS, step: 1, 'data-testid': 'automation-bot-takeover' } }}
          />
        )}
        <DuncitButton type="submit" variant="contained" disabled={submitting || !formState.isValid} data-testid="automation-bot-save">
          {submitting ? t('ai.automation.builder.saving') : t('ai.automation.bot.save')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
