import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, TextField, Typography } from '@mui/material';
import { TimeOfDayField } from '@duncit/availability-calendar';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch } from '@duncit/forms';
import { RadiusField, useStrategicTranslation } from '@duncit/strategic-network';
import { makeNearbySettingsSchema, NEARBY_EVERY_DAYS, type NearbySettingsValues } from './settings.types';

interface Props {
  initialValues: NearbySettingsValues;
  onSubmit: (values: NearbySettingsValues) => Promise<void>;
}

/** On or off, every how many days, at what time, and the radius a new list starts with. */
export default function NearbySettingsForm({ initialValues, onSubmit }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const { control, handleSubmit, formState } = useForm<NearbySettingsValues>({ defaultValues: initialValues, resolver: zodResolver(makeNearbySettingsSchema(t)), mode: 'onTouched' });
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit((values) => onSubmit(values))} spacing={2} data-testid="nearby-settings-form">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('strategic.nearby.settings.hint')}
      </Typography>
      <RhfSwitch control={control} name="auto_refresh" label={t('strategic.nearby.settings.on')} />
      <Controller
        control={control}
        name="every_days"
        render={({ field: { ref, value, onChange, ...field }, fieldState: { error } }) => (
          <TextField
            {...field}
            inputRef={ref}
            size="small"
            type="number"
            label={t('strategic.nearby.settings.every')}
            value={Number.isNaN(value) ? '' : value}
            onChange={(event) => onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
            error={Boolean(error)}
            helperText={error?.message}
            slotProps={{ htmlInput: { ...NEARBY_EVERY_DAYS, step: 1, 'data-testid': 'nearby-every-days' } }}
          />
        )}
      />
      <TimeOfDayField control={control} name="run_time" label={t('strategic.nearby.settings.time')} testId="nearby-run-time" />
      <RadiusField control={control} name="default_radius_km" label={t('strategic.nearby.settings.radius')} />
      <DuncitButton type="submit" variant="contained" disabled={formState.isSubmitting} data-testid="nearby-settings-save" sx={{ alignSelf: 'flex-start' }}>
        {t('strategic.nearby.settings.save')}
      </DuncitButton>
    </Stack>
  );
}
