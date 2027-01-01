import { ScrollView, YStack } from 'tamagui';

import { VibeSubChip } from '@/components/home/HomeVibeChips';
import { AIRY_SPACE } from '@/components/ui-standard';
import type { CategoryDarkIcons } from '@/hooks/useCategoryDarkIcons';
import type { VibeCategory } from '@/hooks/useHomeFeed';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  categories: VibeCategory[];
  selectedId: string;
  onSelect: (id: string) => void;
  allIcon?: string | null;
  darkIcons: CategoryDarkIcons;
}

/** The categories as compact chips, fixed at the top of Home while it is
 * scrolled past their tiles. mWeb twin: home-page/StickyCategoryBar. */
export function StickyCategoryBar({
  categories,
  selectedId,
  onSelect,
  allIcon,
  darkIcons,
}: Readonly<Props>) {
  const { t } = useTranslation();
  if (categories.length === 0) return null;

  return (
    <YStack
      testID="home-sticky-categories"
      position="absolute"
      top={0}
      left={0}
      right={0}
      paddingVertical={8}
      backgroundColor="$background"
      borderBottomWidth={1}
      borderColor="$cardBorder"
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingHorizontal: AIRY_SPACE.gutter }}
      >
        <VibeSubChip
          testID="sticky-chip-all"
          label={t('mweb.home.vibeAll')}
          icon={darkIcons.all(selectedId === '') ?? allIcon ?? undefined}
          selected={selectedId === ''}
          onPress={() => onSelect('')}
        />
        {categories.map((category) => {
          const selected =
            category.id === selectedId || category.subs.some((s) => s.id === selectedId);
          return (
            <VibeSubChip
              key={category.id}
              testID={`sticky-chip-${category.id}`}
              label={category.name}
              icon={darkIcons.of(category.id, selected) ?? category.icon}
              selected={selected}
              onPress={() => onSelect(category.id === selectedId ? '' : category.id)}
            />
          );
        })}
      </ScrollView>
    </YStack>
  );
}
