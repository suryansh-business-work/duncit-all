import { useMemo } from 'react';
import { Controller, useForm, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, XStack, YStack } from 'tamagui';
import {
  makeNearbyFilterSchema,
  nearbyFilterDefaults,
  type NearbyFilterValues,
} from '@duncit/forms/schemas';
import { NEARBY_PODS_LIMITS } from '@duncit/utils';

import { spacing } from '@duncit/auth-tokens';
import { AppSlider } from '@/components/AppSlider';
import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';

interface SliderFieldProps {
  control: Control<NearbyFilterValues>;
  name: keyof NearbyFilterValues;
  label: string;
  valueText: (value: number) => string;
  min: number;
  max: number;
}

/** One labelled slider bound to the form, with the value in words and the schema's message under it. */
function SliderField({ control, name, label, valueText, min, max }: Readonly<SliderFieldProps>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange }, fieldState }) => (
        <YStack gap={8}>
          <XStack gap={spacing.sm} justifyContent="space-between" alignItems="baseline">
            <Text flexShrink={1} fontSize={14} fontWeight="600" color="$color">
              {label}
            </Text>
            <Text testID={`nearby-filter-${name}-value`} fontSize={13} color="$muted">
              {valueText(value)}
            </Text>
          </XStack>
          <AppSlider
            testID={`nearby-filter-${name}`}
            min={min}
            max={max}
            step={1}
            value={[value]}
            // One thumb, so the last value is the only one.
            onValueChange={(thumbs) => onChange(thumbs.reduce((_, only) => only, min))}
            aria-label={label}
            aria-valuetext={valueText(value)}
          />
          {fieldState.error ? (
            <Text role="alert" fontSize={12} color="$danger">
              {fieldState.error.message}
            </Text>
          ) : null}
        </YStack>
      )}
    />
  );
}

/**
 * Distance (1–25 km) and how many pods to show (0–100), RHF + the shared Zod
 * schema mWeb's dialog uses, so both refuse the same values with the same
 * words. Reset puts the defaults back; Show pods hands the values over.
 * mWeb twin: nearby-filter-form.
 */
export function NearbyFilterForm({
  values,
  onApply,
}: Readonly<{ values: NearbyFilterValues; onApply: (values: NearbyFilterValues) => void }>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeNearbyFilterSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<NearbyFilterValues>({
    defaultValues: values,
    resolver: zodResolver(schema),
  });
  const { radiusMinKm, radiusMaxKm, podsMin, podsMax } = NEARBY_PODS_LIMITS;

  return (
    <YStack gap={20} padding={16} testID="nearby-filter-form">
      <SliderField
        control={control}
        name="radius_km"
        label={t('discoverNearby.filter.radius')}
        valueText={(radius) => t('discoverNearby.filter.radiusValue', { vars: { radius } })}
        min={radiusMinKm}
        max={radiusMaxKm}
      />
      <SliderField
        control={control}
        name="limit"
        label={t('discoverNearby.filter.count')}
        valueText={(count) => t('discoverNearby.filter.countValue', { vars: { count } })}
        min={podsMin}
        max={podsMax}
      />
      <XStack gap={12}>
        <YStack flex={1}>
          <DuncitButton
            testID="nearby-filter-reset"
            variant="outline"
            label={t('discoverNearby.filter.reset')}
            onPress={() => reset(nearbyFilterDefaults)}
            fullWidth
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            testID="nearby-filter-apply"
            label={t('discoverNearby.filter.apply')}
            onPress={handleSubmit(onApply)}
            fullWidth
          />
        </YStack>
      </XStack>
    </YStack>
  );
}
