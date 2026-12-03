import { useFieldArray, useWatch, type Control, type FieldErrors } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { capacityTotal, type VenueTypeCapacityValues } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FieldLabel } from '@/components/Field';
import { FormTextField } from '@/components/FormTextField';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<VenueTypeCapacityValues>;
  errors: FieldErrors<VenueTypeCapacityValues>;
  /** `venueRegistrationConfig.capacity_item_limit`. */
  limit: number;
}

/** The venue's spaces: each a label and how many people it holds, added and removed, with their total. */
export function CapacityRows({ control, errors, limit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const { fields, append, remove } = useFieldArray({ control, name: 'capacity_items' });
  const items = useWatch({ control, name: 'capacity_items' });
  const total = capacityTotal(items);
  const atLimit = fields.length >= limit;
  const listError = errors.capacity_items?.root?.message ?? errors.capacity_items?.message;

  return (
    <YStack gap={12}>
      <XStack alignItems="center" justifyContent="space-between">
        <FieldLabel label={t('partners.common.capacity')} required testID="capacity" />
        {total > 0 ? (
          <Text testID="capacity-total" fontSize={13} fontWeight="600" color="$primary">
            {t('partners.venueSetup.capacityTotal', { vars: { total } })}
          </Text>
        ) : null}
      </XStack>
      <Text fontSize={12} color="$muted">
        {t('partners.venueSetup.capacityHint')}
      </Text>
      <FieldError message={listError} testID="capacity-list-error" />
      {fields.map((row, index) => (
        <XStack key={row.id} gap={8} alignItems="flex-start" testID={`capacity-item-${index}`}>
          <YStack flex={2}>
            <FormTextField
              control={control}
              name={`capacity_items.${index}.label`}
              label={t('partners.registerVenuePage.whatIsThisCapacityFor')}
              hint={t('partners.venueSetup.capacityLabelHint')}
              required
            />
          </YStack>
          <YStack flex={1}>
            <FormTextField
              control={control}
              name={`capacity_items.${index}.capacity`}
              label={t('partners.common.capacity')}
              hint={t('partners.venueSetup.capacityValueHint')}
              keyboardType="number-pad"
              required
            />
          </YStack>
          <XStack
            testID={`capacity-item-${index}-remove`}
            role="button"
            aria-label={t('partners.registerVenuePage.removeCapacityEntry')}
            tabIndex={0}
            hitSlop={8}
            marginTop={28}
            padding={6}
            pressStyle={PRESS_STYLE.inline}
            onPress={() => remove(index)}
          >
            <MaterialIcons name="delete-outline" size={22} color={muted} />
          </XStack>
        </XStack>
      ))}
      {atLimit ? (
        <Text role="status" testID="capacity-limit" fontSize={12} color="$muted">
          {t('partners.venueSetup.capacityLimit', { vars: { max: limit } })}
        </Text>
      ) : null}
      <XStack>
        <DuncitButton
          testID="capacity-add"
          label={t('partners.venueSetup.addCapacity')}
          onPress={() => append({ label: '', capacity: '' })}
          disabled={atLimit}
          variant="outline"
          tone="neutral"
          size="sm"
        />
      </XStack>
    </YStack>
  );
}
