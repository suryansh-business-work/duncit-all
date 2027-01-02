import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { variantLabel, type Variant } from '@/components/details/ProductDetailSheet/types';

interface Props {
  variants: Variant[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** The product's variant chips — the picked one filled with ink; picking swaps
 * the shown price, stock and images. RN twin of mWeb's VariantPills. */
export function ProductVariantPills({ variants, selectedId, onSelect }: Readonly<Props>) {
  return (
    <XStack gap={10} flexWrap="wrap">
      {variants.map((v) => {
        const selected = v.id === selectedId;
        return (
          <XStack
            key={v.id}
            testID={`variant-${v.id}`}
            role="button"
            tabIndex={0}
            aria-pressed={selected}
            accessibilityState={{ selected }}
            onPress={() => onSelect(v.id)}
            minWidth={52}
            height={44}
            paddingHorizontal={12}
            alignItems="center"
            justifyContent="center"
            borderRadius={12}
            borderWidth={1}
            borderColor={selected ? '$color' : '$borderColor'}
            backgroundColor={selected ? '$color' : '$surface'}
            pressStyle={PRESS_STYLE.control}
          >
            <Text fontSize={14} fontWeight="700" color={selected ? '$surface' : '$color'}>
              {variantLabel(v)}
            </Text>
          </XStack>
        );
      })}
    </XStack>
  );
}
