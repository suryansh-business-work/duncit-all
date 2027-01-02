import { ScrollView, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { gigCategoryShortTitle, type GigCategory } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { GigIconTile } from './GigIconTile';
import { gigCategoryIcon } from './gigIcons';

interface Props {
  categories: readonly GigCategory[];
  /** The picked category id, '' for all. */
  value: string;
  onChange: (categoryId: string) => void;
}

/** The categories as a row of picture tiles that scrolls sideways. mWeb twin: GigCategoryStrip. */
export function GigCategoryStrip({ categories, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const all = t('gigJobs.board.allCategories');
  const tiles = [
    { id: '', name: all, short: all, icon: 'apps' as const },
    ...categories.map((category) => ({
      id: category.id,
      name: category.title,
      short: gigCategoryShortTitle(category.title),
      icon: gigCategoryIcon(category.title),
    })),
  ];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      testID="gig-filter-category"
      flexGrow={0}
    >
      <XStack gap={8} role="radiogroup" aria-label={t('gigJobs.board.category')}>
        {tiles.map((tile) => (
          <YStack
            key={tile.id}
            testID={`gig-filter-category-${tile.id}`}
            role="radio"
            tabIndex={0}
            aria-label={tile.name}
            aria-checked={value === tile.id}
            onPress={() => onChange(tile.id)}
            width={72}
            alignItems="center"
            gap={6}
            pressStyle={PRESS_STYLE.control}
          >
            <GigIconTile icon={tile.icon} size={56} tone="surface" selected={value === tile.id} />
            <Text
              fontSize={12}
              fontWeight="600"
              color={value === tile.id ? '$color' : '$muted'}
              // Two lines, so "All categories" is never cut short.
              numberOfLines={2}
              textAlign="center"
              maxWidth="100%"
            >
              {tile.short}
            </Text>
          </YStack>
        ))}
      </XStack>
    </ScrollView>
  );
}
