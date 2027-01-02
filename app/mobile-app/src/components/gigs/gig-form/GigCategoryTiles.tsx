import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { gigCategoryShortTitle, type GigCategory } from '@duncit/utils';

import { FieldErrorText, FieldLabel } from '@/components/Field';
import { useThemeColors } from '@/hooks/useThemeColors';
import { gigCategoryIcon } from '../gigIcons';

interface Props {
  label: string;
  categories: readonly GigCategory[];
  value: string;
  onChange: (categoryId: string) => void;
  error?: string;
}

/** The categories as a three-across grid of picture tiles. mWeb twin: GigCategoryTiles. */
export function GigCategoryTiles({ label, categories, value, onChange, error }: Readonly<Props>) {
  const { color, onPrimary } = useThemeColors();
  return (
    <YStack gap={8} testID="gig-form-category">
      <FieldLabel label={label} required testID="gig-form-category" />
      <XStack flexWrap="wrap" justifyContent="space-between" rowGap={8} role="radiogroup">
        {categories.map((category) => {
          const selected = category.id === value;
          return (
            <YStack
              key={category.id}
              testID={`gig-form-category-${category.id}`}
              role="radio"
              tabIndex={0}
              aria-label={category.title}
              aria-checked={selected}
              onPress={() => onChange(category.id)}
              width="31.5%"
              minHeight={76}
              paddingHorizontal={4}
              alignItems="center"
              justifyContent="center"
              gap={8}
              borderRadius={16}
              backgroundColor={selected ? '$primary' : '$surface'}
              pressStyle={PRESS_STYLE.control}
            >
              <MaterialIcons
                name={gigCategoryIcon(category.title)}
                size={24}
                color={selected ? onPrimary : color}
              />
              <Text
                fontSize={12}
                fontWeight="600"
                color={selected ? '$onPrimary' : '$color'}
                numberOfLines={1}
                maxWidth="100%"
              >
                {gigCategoryShortTitle(category.title)}
              </Text>
            </YStack>
          );
        })}
        {/* Holds the last row's tiles to the left when it is not full. */}
        {categories.length % 3 === 2 ? <YStack width="31.5%" /> : null}
      </XStack>
      {error ? <FieldErrorText testID="gig-form-category-error">{error}</FieldErrorText> : null}
    </YStack>
  );
}
