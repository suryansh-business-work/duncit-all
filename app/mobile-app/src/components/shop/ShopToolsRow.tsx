import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { ShopSort } from '@/screens/ShopScreen';

const SORT_LABEL_KEYS: Record<ShopSort, string> = {
  NAME: 'mweb.shop.sortButton',
  PRICE_ASC: 'mweb.shop.sortShortLow',
  PRICE_DESC: 'mweb.shop.sortShortHigh',
};

interface ToolProps {
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  /** The number of filters on, badged after the label; none at 0. */
  count?: number;
  onPress: () => void;
}

/** "Sort" or "Filter": an icon and a word that open a sheet. */
function Tool({ testID, icon, label, count = 0, onPress }: Readonly<ToolProps>) {
  const { color: ink } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={count > 0 ? `${label} ${count}` : label}
      onPress={onPress}
      alignItems="center"
      gap={6}
      height={44}
      pressStyle={PRESS_STYLE.inline}
    >
      <MaterialIcons name={icon} size={18} color={ink} />
      <Text fontSize={14} fontWeight="700" color="$color">
        {label}
      </Text>
      {count > 0 ? (
        <YStack
          testID="shop-filter-count"
          minWidth={18}
          height={18}
          paddingHorizontal={4}
          alignItems="center"
          justifyContent="center"
          borderRadius={999}
          backgroundColor="$primary"
        >
          <Text fontSize={11} fontWeight="700" color="$onPrimary">
            {count}
          </Text>
        </YStack>
      ) : null}
    </XStack>
  );
}

interface Props {
  count: number;
  /** While searching the count names results, not products. */
  searching: boolean;
  sort: ShopSort;
  filterCount: number;
  onSort: () => void;
  onFilter: () => void;
}

/** "6 products | Sort | Filter": always in reach above the grid. RN twin of
 * mWeb's ShopToolsRow. */
export function ShopToolsRow({
  count,
  searching,
  sort,
  filterCount,
  onSort,
  onFilter,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const noun = searching ? 'result' : 'product';
  const countKey = count === 1 ? `mweb.shop.${noun}CountOne` : `mweb.shop.${noun}Count`;
  return (
    <XStack
      testID="shop-tools"
      alignItems="center"
      gap={12}
      minHeight={52}
      paddingHorizontal={spacing.screen}
      paddingVertical={4}
    >
      <Text testID="shop-count" aria-live="polite" flex={1} fontSize={13} color="$muted">
        {t(countKey, { vars: { count } })}
      </Text>
      <Tool testID="shop-sort-open" icon="sort" label={t(SORT_LABEL_KEYS[sort])} onPress={onSort} />
      <YStack width={1} height={16} backgroundColor="$borderColor" />
      <Tool
        testID="shop-filter-toggle"
        icon="tune"
        label={t('mweb.shop.filterButton')}
        count={filterCount}
        onPress={onFilter}
      />
    </XStack>
  );
}
