import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, FormControlLabel, FormHelperText, Stack, Switch } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { makeEngagementSettingsSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import type { EngagementSettingsFormProps, EngagementSettingsOutput, EngagementSettingsValues } from './engagement-settings.types';

const toValues = (settings: EngagementSettingsOutput): EngagementSettingsValues => ({
  inactive_after_days: String(settings.inactive_after_days),
  highlight_inactive: settings.highlight_inactive,
});

/** How many quiet days make a partner inactive, and whether their rows turn red. */
export default function EngagementSettingsForm({ initial, onSubmit }: Readonly<EngagementSettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeEngagementSettingsSchema(t), [t]);
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting, isDirty },
  } = useForm<EngagementSettingsValues, unknown, EngagementSettingsOutput>({ resolver: zodResolver(schema), defaultValues: toValues(initial) });

  useEffect(() => {
    reset(toValues(initial));
  }, [initial, reset]);

  return (
    <Stack spacing={2} component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="engagement-settings-form">
      <RhfTextField
        control={control}
        name="inactive_after_days"
        label={t('engagement.settings.days')}
        hint={t('engagement.settings.daysHint')}
        required
        slotProps={{ htmlInput: { inputMode: 'numeric', 'data-testid': 'engagement-settings-days' } }}
      />
      <Controller
        control={control}
        name="highlight_inactive"
        render={({ field }) => (
          <Box>
            <FormControlLabel
              control={
                <Switch
                  checked={field.value}
                  onChange={(_event, checked) => field.onChange(checked)}
                  slotProps={{ input: { 'aria-describedby': 'engagement-settings-highlight-hint' } }}
                  data-testid="engagement-settings-highlight"
                />
              }
              label={t('engagement.settings.highlight')}
            />
            <FormHelperText id="engagement-settings-highlight-hint">{t('engagement.settings.highlightHint')}</FormHelperText>
          </Box>
        )}
      />
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} disabled={isSubmitting || !isDirty} data-testid="engagement-settings-save">
          {t('engagement.settings.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
