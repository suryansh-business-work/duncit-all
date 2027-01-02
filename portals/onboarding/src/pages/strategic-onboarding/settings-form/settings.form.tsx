import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { TimeOfDayField } from '@duncit/availability-calendar';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch } from '@duncit/forms';
import { RadiusField, useStrategicTranslation } from '@duncit/strategic-network';
import NumberField from './NumberField';
import { makeNearbySettingsSchema, NEARBY_EVERY_DAYS, NEARBY_TARGET, type NearbySettingsValues } from './settings.types';

interface Props {
  initialValues: NearbySettingsValues;
  onSubmit: (values: NearbySettingsValues) => Promise<void>;
}

const TARGETS = [
  { name: 'target_hosts', labelKey: 'strategic.nearby.settings.targetHosts', testId: 'nearby-target-hosts' },
  { name: 'target_venues', labelKey: 'strategic.nearby.settings.targetVenues', testId: 'nearby-target-venues' },
  { name: 'target_users', labelKey: 'strategic.nearby.settings.targetUsers', testId: 'nearby-target-users' },
] as const;

/** On or off, every how many days, at what time, the radius a new list starts with and what a ready zone needs. */
export default function NearbySettingsForm({ initialValues, onSubmit }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const { control, handleSubmit, formState } = useForm<NearbySettingsValues>({ defaultValues: initialValues, resolver: zodResolver(makeNearbySettingsSchema(t)), mode: 'onTouched' });
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit((values) => onSubmit(values))} spacing={2} data-testid="nearby-settings-form">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('strategic.nearby.settings.hint')}
      </Typography>
      <RhfSwitch control={control} name="auto_refresh" hint={t('strategic.nearby.settings.onAbout')} label={t('strategic.nearby.settings.on')} />
      <NumberField control={control} name="every_days" label={t('strategic.nearby.settings.every')} hint={t('strategic.nearby.settings.everyAbout')} limits={NEARBY_EVERY_DAYS} testId="nearby-every-days" />
      <TimeOfDayField control={control} name="run_time" label={t('strategic.nearby.settings.time')} testId="nearby-run-time" />
      <RadiusField control={control} name="default_radius_km" label={t('strategic.nearby.settings.radius')} />
      <Typography variant="subtitle2" component="h3">
        {t('strategic.nearby.settings.targets')}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('strategic.nearby.settings.targetsHint')}
      </Typography>
      {TARGETS.map(({ name, labelKey, testId }) => (
        <NumberField key={name} control={control} name={name} label={t(labelKey)} limits={NEARBY_TARGET} testId={testId} />
      ))}
      <DuncitButton type="submit" variant="contained" disabled={formState.isSubmitting} data-testid="nearby-settings-save" sx={{ alignSelf: 'flex-start' }}>
        {t('strategic.nearby.settings.save')}
      </DuncitButton>
    </Stack>
  );
}
