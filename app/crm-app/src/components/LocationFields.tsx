import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { Text, YStack } from 'tamagui';

import { OptionPicker } from '@/components/OptionPicker';
import { RetryNote } from '@/components/RetryNote';
import { useNearbyPlaces } from '@/features/leads-list/useNearbyPlaces';
import { useTranslation } from '@/hooks/useTranslation';

interface Props<T extends FieldValues> {
  control: Control<T>;
  cityName: FieldPath<T>;
  areaName: FieldPath<T>;
  /** Marks the city as required; the schema is what enforces it. */
  required?: boolean;
  hint?: string;
  testID: string;
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

/**
 * City and area from the admin Location list only, as the portal's strict
 * pickers: the areas are the picked city's, and another city clears the area.
 * A city that left the list still shows until it is changed.
 */
export function LocationFields<T extends FieldValues>({
  control,
  cityName,
  areaName,
  required = false,
  hint,
  testID,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const city = useController({ control, name: cityName });
  const area = useController({ control, name: areaName });
  const picked = textOf(city.field.value);
  const places = useNearbyPlaces(picked, t('crmApp.common.loadFailed'));

  const pickCity = (value: string) => {
    if (value === picked) return;
    city.field.onChange(value);
    area.field.onChange('');
  };

  return (
    <YStack gap="$2">
      {hint ? (
        <Text color="$muted" fontSize="$2">
          {hint}
        </Text>
      ) : null}
      <OptionPicker
        label={t('crm.common.city')}
        value={picked}
        options={places.cities}
        onChange={pickCity}
        placeholder={t('crmApp.editor.notSet')}
        noneLabel={t('crmApp.editor.none')}
        error={city.fieldState.error?.message}
        required={required}
        testID={`${testID}-city`}
      />
      <OptionPicker
        label={t('crm.forms.areaLocality')}
        value={textOf(area.field.value)}
        options={places.areas}
        onChange={area.field.onChange}
        placeholder={picked ? t('crmApp.editor.notSet') : t('crmApp.editor.pickCityFirst')}
        noneLabel={t('crmApp.editor.none')}
        error={area.fieldState.error?.message}
        disabled={!picked}
        testID={`${testID}-area`}
      />
      <RetryNote error={places.error} onRetry={places.refetch} testID={`${testID}-places`} />
    </YStack>
  );
}
