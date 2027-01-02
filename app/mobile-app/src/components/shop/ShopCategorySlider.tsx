import { ScrollView, Text, XStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  options: readonly (readonly [string, string])[];
  value: string;
  onSelect: (value: string) => void;
  label: string;
}

/** One swipeable row of super categories; the picked one is filled with ink. RN
 * twin of mWeb's ShopCategorySlider. */
export function ShopCategorySlider({ options, value, onSelect, label }: Readonly<Props>) {
  return (
    <ScrollView
      testID="shop-category-pills"
      aria-label={label}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingTop: 12, paddingHorizontal: spacing.screen, gap: 8 }}
    >
      {options.map(([id, name]) => {
        const selected = value === id;
        return (
          <XStack
            key={id || 'all'}
            testID={`shop-super-${id || 'all'}`}
            role="button"
            tabIndex={0}
            aria-pressed={selected}
            accessibilityState={{ selected }}
            onPress={() => onSelect(id)}
            height={36}
            hitSlop={4}
            paddingHorizontal={16}
            alignItems="center"
            borderRadius={999}
            borderWidth={1}
            borderColor={selected ? '$color' : '$borderColor'}
            backgroundColor={selected ? '$color' : '$surface'}
            pressStyle={PRESS_STYLE.control}
          >
            <Text fontSize={14} fontWeight="700" color={selected ? '$surface' : '$color'}>
              {name}
            </Text>
          </XStack>
        );
      })}
    </ScrollView>
  );
}
