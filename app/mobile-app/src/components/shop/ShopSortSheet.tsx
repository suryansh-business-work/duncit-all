import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { ShopSort } from '@/screens/ShopScreen';

/** The same three sort choices (and copy) as mWeb's SHOP_SORT_OPTIONS. */
export const SHOP_SORT_OPTIONS: readonly { value: ShopSort; labelKey: string }[] = [
  { value: 'NAME', labelKey: 'mweb.shop.sortNameAz' },
  { value: 'PRICE_ASC', labelKey: 'mweb.shop.sortLowHigh' },
  { value: 'PRICE_DESC', labelKey: 'mweb.shop.sortHighLow' },
];

interface Props {
  open: boolean;
  sort: ShopSort;
  onPick: (sort: ShopSort) => void;
  onClose: () => void;
}

/** The "Sort by" bottom sheet: one choice, picked and closed. RN twin of
 * mWeb's ShopSortSheet. */
export function ShopSortSheet({ open, sort, onPick, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  return (
    <DuncitDialog
      testID="shop-sort-sheet"
      open={open}
      onClose={onClose}
      title={t('mweb.shop.sortBy')}
      closeLabel={t('mweb.common.close')}
    >
      <YStack role="radiogroup">
        {SHOP_SORT_OPTIONS.map((option) => {
          const selected = option.value === sort;
          return (
            <XStack
              key={option.value}
              testID={`shop-sort-${option.value}`}
              role="radio"
              aria-checked={selected}
              tabIndex={0}
              onPress={() => {
                onPick(option.value);
                onClose();
              }}
              alignItems="center"
              justifyContent="space-between"
              gap={12}
              minHeight={52}
              pressStyle={PRESS_STYLE.row}
            >
              <Text fontSize={15} fontWeight={selected ? '700' : '500'} color="$color">
                {t(option.labelKey)}
              </Text>
              {selected ? <MaterialIcons name="check" size={22} color={primary} /> : null}
            </XStack>
          );
        })}
      </YStack>
    </DuncitDialog>
  );
}
