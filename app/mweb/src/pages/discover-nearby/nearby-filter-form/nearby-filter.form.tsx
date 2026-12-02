import { useMemo } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Slider, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { NEARBY_PODS_LIMITS } from '@duncit/utils';
import { makeNearbyFilterSchema, nearbyFilterDefaults, type NearbyFilterValues } from './nearby-filter.types';
import { useTranslation } from '../../../i18n/useTranslation';

type FilterResolver = Resolver<NearbyFilterValues, unknown, NearbyFilterValues>;

interface Props {
  values: NearbyFilterValues;
  onApply: (values: NearbyFilterValues) => void;
}

interface SliderFieldProps {
  name: keyof NearbyFilterValues;
  label: string;
  valueText: (value: number) => string;
  min: number;
  max: number;
}

/**
 * Distance and how many pods to show (RHF + Zod + MUI sliders). Sliders keep
 * the value inside the range, and the schema is still the gate, so a value
 * from anywhere else is refused with the range named. Reset puts the defaults
 * back; Show pods hands the values to the page.
 */
export default function NearbyFilterForm({ values, onApply }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeNearbyFilterSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<NearbyFilterValues, unknown, NearbyFilterValues>({
    defaultValues: values,
    resolver: zodResolver(schema) as unknown as FilterResolver,
  });
  const { radiusMinKm, radiusMaxKm, podsMin, podsMax } = NEARBY_PODS_LIMITS;

  const field = ({ name, label, valueText, min, max }: SliderFieldProps) => (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange }, fieldState }) => (
        <Stack spacing={0.5}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Typography id={`nearby-filter-${name}`} variant="subtitle2">
              {label}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`nearby-filter-${name}-value`}>
              {valueText(value)}
            </Typography>
          </Stack>
          <Slider
            value={value}
            min={min}
            max={max}
            step={1}
            onChange={(_, next) => onChange(next)}
            getAriaValueText={valueText}
            slotProps={{ input: { 'aria-labelledby': `nearby-filter-${name}` } }}
          />
          {fieldState.error && (
            <Typography variant="caption" color="error" role="alert">
              {fieldState.error.message}
            </Typography>
          )}
        </Stack>
      )}
    />
  );

  return (
    <Stack component="form" noValidate spacing={2.5} onSubmit={handleSubmit(onApply)} data-testid="nearby-filter-form">
      {field({
        name: 'radius_km',
        label: t('discoverNearby.filter.radius'),
        valueText: (radius) => t('discoverNearby.filter.radiusValue', { vars: { radius } }),
        min: radiusMinKm,
        max: radiusMaxKm,
      })}
      {field({
        name: 'limit',
        label: t('discoverNearby.filter.count'),
        valueText: (count) => t('discoverNearby.filter.countValue', { vars: { count } }),
        min: podsMin,
        max: podsMax,
      })}
      <Stack direction="row" spacing={1.5}>
        <DuncitButton
          variant="outlined"
          size="large"
          sx={{ flex: 1 }}
          data-testid="nearby-filter-reset"
          onClick={() => reset(nearbyFilterDefaults)}
        >
          {t('discoverNearby.filter.reset')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" size="large" sx={{ flex: 1 }} data-testid="nearby-filter-apply">
          {t('discoverNearby.filter.apply')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
