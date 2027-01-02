import { ScrollView } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';

import { ChoiceChip } from '@/components/brand-orders/ChoiceChip';
import { useTranslation } from '@/hooks/useTranslation';

/** The "every brand" choice — the server reads a blank brand id as all of the caller's brands. */
export const ALL_BRANDS = '';

interface Props {
  brands: readonly { id: string; brand_name: string }[];
  value: string;
  onChange: (brandId: string) => void;
  testID: string;
}

/**
 * Filters a list to one of the partner's brands, or all of them. Nothing for a
 * single-brand partner — there is nothing to choose between. RN twin of the
 * Partner app's BrandPicker (allowAll).
 */
export function BrandPickerChips({ brands, value, onChange, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  if (brands.length < 2) return null;
  return (
    <YStack gap={8}>
      <Text fontSize={12} fontWeight="600" color="$muted">
        {t('partners.brandPicker.label')}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <XStack gap={8}>
          <ChoiceChip
            solid
            testID={`${testID}-all`}
            label={t('partners.brandPicker.all')}
            active={value === ALL_BRANDS}
            onPress={() => onChange(ALL_BRANDS)}
          />
          {brands.map((brand) => (
            <ChoiceChip
              solid
              key={brand.id}
              testID={`${testID}-${brand.id}`}
              label={brand.brand_name}
              active={brand.id === value}
              onPress={() => onChange(brand.id)}
            />
          ))}
        </XStack>
      </ScrollView>
    </YStack>
  );
}
