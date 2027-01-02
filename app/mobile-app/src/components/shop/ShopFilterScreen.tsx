import { useState } from 'react';
import { Modal } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { FilterPanel, type FilterDimension } from '@/components/shop/FilterPanel';
import type { ShopFilters } from '@/hooks/useShopFilters';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

const DIMENSIONS: readonly (readonly [FilterDimension, string])[] = [
  ['category', 'mweb.common.category'],
  ['sub', 'mweb.shop.subCategory'],
  ['rating', 'mweb.shop.rating'],
  ['availability', 'mweb.shop.availability'],
];

/** Which rail entries carry a value, for the dot beside their name. */
function hasValue(filters: ShopFilters): Record<FilterDimension, boolean> {
  return {
    category: filters.superId !== '',
    sub: filters.categoryId !== '',
    rating: filters.minRating !== '0',
    availability: filters.includeOutOfStock,
  };
}

interface Props {
  open: boolean;
  filters: ShopFilters;
  onClose: () => void;
}

/** The full-screen filters: dimensions on a rail, their choices beside it. A
 * choice applies at once, and the button says how many products that leaves.
 * RN twin of mWeb's ShopFilterScreen. */
export function ShopFilterScreen({ open, filters, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const [dimension, setDimension] = useState<FilterDimension>('category');
  const marked = hasValue(filters);
  const count = filters.visible.length;
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <ModalThemeScope>
        <YStack flex={1} testID="shop-filters" backgroundColor="$surface">
          <ModalSafeArea edges={['top', 'bottom']} style={{ flex: 1 }}>
            <XStack
              alignItems="center"
              paddingTop={spacing.sm}
              paddingBottom={spacing.sm}
              paddingRight={spacing.sm}
              paddingLeft={spacing.screen}
              borderBottomWidth={1}
              borderColor="$borderColor"
            >
              <Text role="heading" flex={1} fontSize={20} fontWeight="700" color="$color">
                {t('mweb.shop.filtersTitle')}
              </Text>
              <XStack
                testID="shop-filter-close"
                role="button"
                tabIndex={0}
                aria-label={t('mweb.shop.closeFilters')}
                onPress={onClose}
                width={44}
                height={44}
                alignItems="center"
                justifyContent="center"
                borderRadius={999}
                pressStyle={PRESS_STYLE.control}
              >
                <MaterialIcons name="close" size={24} color={ink} />
              </XStack>
            </XStack>
            <XStack flex={1}>
              <YStack width={140} backgroundColor="$soft">
                {DIMENSIONS.map(([key, labelKey]) => {
                  const active = key === dimension;
                  return (
                    <XStack
                      key={key}
                      testID={`shop-filter-rail-${key}`}
                      role="button"
                      aria-pressed={active}
                      accessibilityState={{ selected: active }}
                      tabIndex={0}
                      onPress={() => setDimension(key)}
                      height={56}
                      paddingHorizontal={12}
                      alignItems="center"
                      justifyContent="space-between"
                      gap={4}
                      borderLeftWidth={3}
                      borderColor={active ? '$primary' : 'transparent'}
                      backgroundColor={active ? '$surface' : 'transparent'}
                      pressStyle={PRESS_STYLE.row}
                    >
                      <Text
                        flexShrink={1}
                        fontSize={14}
                        fontWeight="700"
                        color={active ? '$color' : '$muted'}
                      >
                        {t(labelKey)}
                      </Text>
                      {marked[key] ? (
                        <YStack
                          testID={`shop-filter-dot-${key}`}
                          width={7}
                          height={7}
                          borderRadius={999}
                          backgroundColor="$primary"
                        />
                      ) : null}
                    </XStack>
                  );
                })}
              </YStack>
              <ScrollView flex={1} contentContainerStyle={{ paddingHorizontal: spacing.screen }}>
                <FilterPanel dimension={dimension} filters={filters} />
              </ScrollView>
            </XStack>
            <XStack
              gap={12}
              alignItems="center"
              paddingHorizontal={spacing.screen}
              paddingTop={12}
              paddingBottom={12}
              borderTopWidth={1}
              borderColor="$borderColor"
            >
              <YStack width={110}>
                <DuncitButton
                  testID="shop-filter-clear"
                  variant="ghost"
                  tone="neutral"
                  fullWidth
                  label={t('mweb.shop.clearAll')}
                  onPress={filters.clearFilters}
                />
              </YStack>
              <YStack flex={1}>
                <DuncitButton
                  testID="shop-filter-apply"
                  size="lg"
                  radius={14}
                  fullWidth
                  label={t(count === 1 ? 'mweb.shop.showProductsOne' : 'mweb.shop.showProducts', {
                    vars: { count },
                  })}
                  onPress={onClose}
                />
              </YStack>
            </XStack>
          </ModalSafeArea>
        </YStack>
      </ModalThemeScope>
    </Modal>
  );
}
