import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import type { ShopFilters } from '@/hooks/useShopFilters';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

export type FilterDimension = 'category' | 'sub' | 'rating' | 'availability';

type Option = readonly [string, string];

interface ListProps {
  options: readonly Option[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  idPrefix: string;
}

/** One dimension's choices: a full-width radio row each. */
function OptionList({ options, value, onChange, label, idPrefix }: Readonly<ListProps>) {
  const { muted, primary } = useThemeColors();
  return (
    <YStack role="radiogroup" aria-label={label}>
      {options.map(([id, name]) => {
        const selected = value === id;
        return (
          <XStack
            key={id || 'all'}
            testID={`${idPrefix}-${id || 'all'}`}
            role="radio"
            aria-checked={selected}
            tabIndex={0}
            onPress={() => onChange(id)}
            alignItems="center"
            gap={12}
            minHeight={52}
            borderBottomWidth={1}
            borderColor="$borderColor"
            pressStyle={PRESS_STYLE.row}
          >
            <MaterialIcons
              name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
              size={22}
              color={selected ? primary : muted}
            />
            <Text flex={1} fontSize={15} fontWeight={selected ? '700' : '500'} color="$color">
              {name}
            </Text>
          </XStack>
        );
      })}
    </YStack>
  );
}

/** The choices of the dimension picked on the rail. RN twin of mWeb's FilterPanel. */
export function FilterPanel({
  dimension,
  filters,
}: Readonly<{ dimension: FilterDimension; filters: ShopFilters }>) {
  const { t } = useTranslation();
  const all: Option = ['', t('mweb.common.all')];
  if (dimension === 'category')
    return (
      <OptionList
        idPrefix="shop-filter-super"
        label={t('mweb.common.category')}
        options={[all, ...filters.superOptions]}
        value={filters.superId}
        onChange={filters.selectSuper}
      />
    );
  if (dimension === 'rating')
    return (
      <OptionList
        idPrefix="shop-rating"
        label={t('mweb.shop.rating')}
        options={[
          ['0', t('mweb.common.all')],
          ['3', t('mweb.shop.ratingUp', { vars: { stars: 3 } })],
          ['4', t('mweb.shop.ratingUp', { vars: { stars: 4 } })],
        ]}
        value={filters.minRating}
        onChange={filters.setMinRating}
      />
    );
  if (dimension === 'availability')
    return (
      <OptionList
        idPrefix="shop-stock"
        label={t('mweb.shop.availability')}
        options={[
          ['in', t('mweb.shop.inStockOnly')],
          ['all', t('mweb.shop.includeOutOfStock')],
        ]}
        value={filters.includeOutOfStock ? 'all' : 'in'}
        onChange={(value) => filters.setIncludeOutOfStock(value === 'all')}
      />
    );
  if (!filters.superId)
    return (
      <Text testID="shop-filter-pick-category" paddingVertical={16} fontSize={14} color="$muted">
        {t('mweb.shop.pickCategoryFirst')}
      </Text>
    );
  return (
    <>
      <OptionList
        idPrefix="shop-cat"
        label={t('mweb.common.category')}
        options={[all, ...filters.categoryOptions]}
        value={filters.categoryId}
        onChange={filters.selectCategory}
      />
      {filters.subOptions.length > 0 ? (
        <OptionList
          idPrefix="shop-sub"
          label={t('mweb.shop.subCategory')}
          options={[all, ...filters.subOptions]}
          value={filters.subId}
          onChange={filters.setSubId}
        />
      ) : null}
    </>
  );
}
