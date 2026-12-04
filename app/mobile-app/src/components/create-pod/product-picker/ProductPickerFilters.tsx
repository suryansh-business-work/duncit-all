import { MaterialIcons } from '@expo/vector-icons';
import { Input, Text, XStack, YStack } from 'tamagui';
import { layout } from '@duncit/auth-tokens';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import {
  POD_PRODUCT_SORTS,
  podProductActiveFilterCount,
  type PodProductCriteria,
  type PodProductSort,
} from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  criteria: PodProductCriteria;
  onChange: (next: PodProductCriteria) => void;
  onClear: () => void;
  brands: string[];
}

interface ChipProps {
  label: string;
  active: boolean;
  onPress: () => void;
  testID: string;
}

/** A single filter chip. Hoisted to module scope (S6478). */
function FilterChip({ label, active, onPress, testID }: Readonly<ChipProps>) {
  return (
    <XStack
      testID={testID}
      tabIndex={0}
      role="checkbox"
      aria-label={label}
      aria-checked={active}
      onPress={onPress}
      minHeight={layout.chipHeight}
      alignItems="center"
      paddingHorizontal={14}
      borderRadius={999}
      backgroundColor={active ? '$primary' : '$surface'}
      pressStyle={PRESS_STYLE.control}
    >
      <Text fontSize={13} fontWeight="600" color={active ? '$onPrimary' : '$color'}>
        {label}
      </Text>
    </XStack>
  );
}

/** Search + brand + stock + sort for the native picker. The category cascade is
 * NOT here: the catalogue is already narrowed to the pod's Super → Category →
 * Sub, so a category filter over it could only ever empty the list. mWeb twin. */
export function ProductPickerFilters({ criteria, onChange, onClear, brands }: Readonly<Props>) {
  const { muted } = useThemeColors();
  const { t } = useTranslation();
  const activeCount = podProductActiveFilterCount(criteria);
  const patch = (next: Partial<PodProductCriteria>) => onChange({ ...criteria, ...next });

  return (
    <YStack gap={10}>
      <XStack
        alignItems="center"
        gap={8}
        height={48}
        paddingHorizontal={16}
        borderRadius={999}
        backgroundColor="$surface"
      >
        <MaterialIcons name="search" size={18} color={muted} />
        <Input
          testID="product-search"
          flex={1}
          value={criteria.search}
          onChangeText={(search) => patch({ search })}
          placeholder={t('podProduct.searchPlaceholder')}
          aria-label={t('podProduct.searchPlaceholder')}
          borderWidth={0}
          backgroundColor="transparent"
          fontSize={14}
        />
      </XStack>

      {brands.length > 0 ? (
        <XStack gap={layout.chipGap} flexWrap="wrap">
          <FilterChip
            testID="product-brand-all"
            label={t('podProduct.allBrands')}
            active={criteria.brand === ''}
            onPress={() => patch({ brand: '' })}
          />
          {brands.map((brand) => (
            <FilterChip
              key={brand}
              testID={`product-brand-${brand}`}
              label={brand}
              active={criteria.brand === brand}
              onPress={() => patch({ brand })}
            />
          ))}
        </XStack>
      ) : null}

      <XStack gap={layout.chipGap} flexWrap="wrap">
        {POD_PRODUCT_SORTS.map((option) => (
          <FilterChip
            key={option.value}
            testID={`product-sort-${option.value}`}
            label={t(option.labelKey)}
            active={criteria.sort === option.value}
            onPress={() => patch({ sort: option.value as PodProductSort })}
          />
        ))}
      </XStack>

      <XStack alignItems="center" gap={10} flexWrap="wrap">
        <XStack
          testID="product-in-stock"
          tabIndex={0}
          role="button"
          aria-label={t('podProduct.inStockOnly')}
          aria-pressed={criteria.inStockOnly}
          onPress={() => patch({ inStockOnly: !criteria.inStockOnly })}
          alignItems="center"
          gap={6}
          pressStyle={PRESS_STYLE.row}
        >
          <MaterialIcons
            name={criteria.inStockOnly ? 'check-box' : 'check-box-outline-blank'}
            size={20}
            color={muted}
          />
          <Text fontSize={13} color="$color">
            {t('podProduct.inStockOnly')}
          </Text>
        </XStack>
        <XStack flex={1} />
        {activeCount > 0 ? (
          <XStack
            testID="product-clear-filters"
            tabIndex={0}
            role="button"
            aria-label={t('podProduct.clearFilters')}
            onPress={onClear}
            pressStyle={PRESS_STYLE.row}
          >
            <Text fontSize={13} fontWeight="600" color="$accent">
              {t('podProduct.clearFilters')}
            </Text>
          </XStack>
        ) : null}
      </XStack>
    </YStack>
  );
}
