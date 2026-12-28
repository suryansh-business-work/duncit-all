import { useController, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { adDayLabel, type AdRequestFormValues } from '@duncit/forms/schemas';

import { AppSlider } from '@/components/AppSlider';
import { DateTimePickerField } from '@/components/venue-availability/DateTimePickerField';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<AdRequestFormValues, unknown, AdRequestFormValues>;
  /** Marketing's campaign-length window. */
  window: { min: number; max: number };
}

/** When the ad starts and how many days it runs. Web twin: AdScheduleFields. */
export function AdScheduleFields({ control, window }: Readonly<Props>) {
  const { t } = useTranslation();
  const start = useController({ control, name: 'start_at' });
  const duration = useController({ control, name: 'duration_days' });
  const days = duration.field.value;
  const from = adDayLabel(window.min, t);
  const to = adDayLabel(window.max, t);
  const label = t('adRequest.form.duration', {
    vars: { days: t('adRequest.days', { count: days }), from, to },
  });
  return (
    <>
      <YStack gap={4}>
        <DateTimePickerField
          label={t('adRequest.form.startDate')}
          value={new Date(start.field.value)}
          minDateTime={new Date(new Date().setHours(0, 0, 0, 0))}
          onChange={(picked) => start.field.onChange(picked.toISOString())}
          hint={t('adRequest.form.startDateHint')}
          testID="ad-start"
        />
        <FieldError message={start.fieldState.error?.message} testID="ad-start-error" />
      </YStack>
      <YStack gap={12}>
        <Text fontSize={13} color="$color" testID="ad-duration-label">
          {label}
        </Text>
        <AppSlider
          testID="ad-duration"
          aria-label={label}
          min={window.min}
          max={window.max}
          step={1}
          value={[days]}
          onValueChange={([next]) => duration.field.onChange(next)}
        />
        <XStack justifyContent="space-between">
          <Text fontSize={12} color="$muted">
            {from}
          </Text>
          <Text fontSize={12} color="$muted">
            {to}
          </Text>
        </XStack>
        <FieldError message={duration.fieldState.error?.message} testID="ad-duration-error" />
      </YStack>
    </>
  );
}
