import { Text, XStack, YStack } from 'tamagui';
import { categoryTileName, hostCategoryKeyOf } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { CategoryMark } from '@/components/CategoryMark';
import { useCategoryTileIcon } from '@/hooks/useCategoryDarkIcons';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { CreatePodCategoryIcon, CreatePodHostCategory } from '../create-pod.types';

interface Props {
  categories: readonly CreatePodHostCategory[];
  categoryIcons: CreatePodCategoryIcon[];
  onPick: (categoryKey: string) => void;
}

/** The host's categories as tiles, three to a row, each with its admin-set
 * icon. mWeb twin: StartCategoryGrid. */
export function StartCategoryGrid({ categories, categoryIcons, onPick }: Readonly<Props>) {
  const tileIcon = useCategoryTileIcon(categoryIcons);
  const { primary } = useThemeColors();
  return (
    <XStack flexWrap="wrap" marginHorizontal={-5}>
      {categories.map((category) => {
        const key = hostCategoryKeyOf(category);
        const name = categoryTileName(category);
        return (
          <YStack key={key} width="33.33%" padding={5}>
            <YStack
              testID={`create-pod-start-category-${key}`}
              role="button"
              tabIndex={0}
              aria-label={name}
              onPress={() => onPick(key)}
              alignItems="center"
              gap={8}
              minHeight={104}
              paddingHorizontal={8}
              paddingVertical={12}
              borderRadius={20}
              borderWidth={1}
              borderColor="$cardBorder"
              backgroundColor="$surface"
              pressStyle={PRESS_STYLE.control}
            >
              <YStack
                width={40}
                height={40}
                borderRadius={20}
                backgroundColor="$soft"
                alignItems="center"
                justifyContent="center"
                overflow="hidden"
              >
                <CategoryMark
                  testID={`create-pod-start-category-${key}-mark`}
                  icon={tileIcon(category, false)}
                  size={22}
                  tint={primary}
                />
              </YStack>
              <Text fontSize={13} fontWeight="600" color="$color" textAlign="center">
                {name}
              </Text>
            </YStack>
          </YStack>
        );
      })}
    </XStack>
  );
}
