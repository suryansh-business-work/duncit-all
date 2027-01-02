import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import type { ShopFilters } from '@/hooks/useShopFilters';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Applied {
  key: string;
  label: string;
  clear: () => void;
}

const nameOf = (options: ShopFilters['superOptions'], id: string): string | undefined =>
  options.find(([value]) => value === id)?.[1];

/** What is narrowing the list right now, each with its own way out. RN twin of
 * mWeb's AppliedFilterChips. */
export function AppliedFilterChips({ filters }: Readonly<{ filters: ShopFilters }>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const category = nameOf(filters.superOptions, filters.superId);
  const sub =
    nameOf(filters.subOptions, filters.subId) ??
    nameOf(filters.categoryOptions, filters.categoryId);
  const applied: Applied[] = [];
  if (category)
    applied.push({ key: 'category', label: category, clear: () => filters.selectSuper('') });
  if (sub) applied.push({ key: 'sub', label: sub, clear: () => filters.selectCategory('') });
  if (filters.minRating !== '0')
    applied.push({
      key: 'rating',
      label: t('mweb.shop.ratingUp', { vars: { stars: filters.minRating } }),
      clear: () => filters.setMinRating('0'),
    });
  if (filters.includeOutOfStock)
    applied.push({
      key: 'stock',
      label: t('mweb.shop.includeOutOfStock'),
      clear: () => filters.setIncludeOutOfStock(false),
    });
  if (applied.length === 0) return null;
  return (
    <XStack
      testID="shop-applied"
      flexWrap="wrap"
      alignItems="center"
      gap={8}
      paddingHorizontal={spacing.screen}
      paddingBottom={14}
    >
      {applied.map((item) => (
        <XStack
          key={item.key}
          testID={`shop-applied-${item.key}`}
          role="button"
          tabIndex={0}
          aria-label={t('mweb.shop.removeFilter', { vars: { name: item.label } })}
          onPress={item.clear}
          alignItems="center"
          gap={6}
          height={32}
          hitSlop={6}
          paddingHorizontal={12}
          borderRadius={999}
          backgroundColor="$primarySoft"
          pressStyle={PRESS_STYLE.control}
        >
          <Text fontSize={13} fontWeight="700" color="$color">
            {item.label}
          </Text>
          <MaterialIcons name="close" size={14} color={ink} />
        </XStack>
      ))}
      <XStack
        testID="shop-applied-clear"
        role="button"
        tabIndex={0}
        onPress={filters.clearFilters}
        marginLeft="auto"
        minHeight={32}
        hitSlop={6}
        alignItems="center"
        pressStyle={PRESS_STYLE.inline}
      >
        <Text fontSize={13} fontWeight="700" color="$primary">
          {t('mweb.shop.clearAll')}
        </Text>
      </XStack>
    </XStack>
  );
}
