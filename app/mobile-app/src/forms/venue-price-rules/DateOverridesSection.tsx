import { useFieldArray, type Control } from 'react-hook-form';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SectionHeader } from '@/components/SectionHeader';
import { useTranslation } from '@/hooks/useTranslation';
import { DateOverrideRow } from './DateOverrideRow';
import { blankOverride, type DateOverridesValues } from './date-overrides.types';

/** Price Rules' date overrides: each listed with its dates, added and removed here. */
export function DateOverridesSection({
  control,
}: Readonly<{ control: Control<DateOverridesValues> }>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'overrides' });

  return (
    <YStack gap={12} testID="price-overrides">
      <SectionHeader title={t('venuePricing.rules.typeOverride')} />
      <Text fontSize={12} color="$muted">
        {t('venuePricing.rules.subtitle')}
      </Text>
      {fields.map((field, index) => (
        <DateOverrideRow
          key={field.id}
          index={index}
          control={control}
          onRemove={() => remove(index)}
        />
      ))}
      <DuncitButton
        testID="price-overrides-add"
        label={t('availability.pricingModule.addOverrideRule')}
        onPress={() => append(blankOverride())}
        variant="outline"
        tone="neutral"
        fullWidth
      />
    </YStack>
  );
}
