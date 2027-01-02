import { Controller, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import type { VenueTypeValues } from '@duncit/forms/schemas';

import { FieldLabel } from '@/components/Field';
import { SelectChip } from '@/components/venue-availability/SelectChip';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<VenueTypeValues>;
  /** The catalogue's types (`venueRegistrationConfig.venue_types`). */
  types: readonly string[];
  /** An approved venue's type is fixed; it is shown, not offered. */
  locked: boolean;
}

/** The venue type — one of the server's types, picked as a chip; read-only once approved. */
export function VenueTypeField({ control, types, locked }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = t('partners.registerVenuePage.venueType');
  return (
    <Controller
      control={control}
      name="venue_type"
      render={({ field, fieldState }) => (
        <YStack gap={spacing.labelField}>
          <FieldLabel label={label} required testID="venue-type" />
          {locked ? (
            <Text testID="venue-type-locked" fontSize={15} fontWeight="600" color="$color">
              {field.value}
            </Text>
          ) : (
            <XStack gap={8} flexWrap="wrap" role="radiogroup" aria-label={label}>
              {types.map((type) => (
                <SelectChip
                  key={type}
                  testID={`venue-type-${type}`}
                  role="radio"
                  label={type}
                  selected={field.value === type}
                  onPress={() => field.onChange(type)}
                />
              ))}
            </XStack>
          )}
          <FieldError message={fieldState.error?.message} testID="venue-type-error" />
          <Text fontSize={12} color="$muted">
            {locked
              ? t('partners.venueSetup.venueTypeLockedHint')
              : t('partners.venueSetup.venueTypeHint')}
          </Text>
        </YStack>
      )}
    />
  );
}
