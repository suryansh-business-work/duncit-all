import type { ReactNode } from 'react';
import { ScrollView, Text, XStack, YStack } from 'tamagui';

import { VibeCategoryTab, VibeChipMark } from '@/components/home/VibeCategoryTab';
import { AIRY_SPACE } from '@/components/ui-standard';
import type { VibeCategory } from '@/hooks/useHomeFeed';
import type { CategoryDarkIcons } from '@/hooks/useCategoryDarkIcons';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hitSlopFor } from '@/utils/hit-slop';

interface HomeVibeChipsProps {
  categories: VibeCategory[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** Admin-managed icon for the leading "All" chip (branding). */
  allIcon?: string | null;
  /** The dark-mode icons (useCategoryDarkIcons); without them every chip draws its `icon`. */
  darkIcons?: CategoryDarkIcons;
  /** Optional trailing slot above the chips (Home's filter now sits beside the search bar). */
  action?: ReactNode;
}

/** A sub-category pill's icon circle — smaller, to sit inside the 32px pill. */
const SUB_CIRCLE = 20;

const NO_DARK_ICONS: CategoryDarkIcons = { of: () => undefined, all: () => undefined };

interface VibeSubChipProps {
  testID: string;
  label: string;
  /** Admin-set sub-category icon; the pill stays label-only without one. */
  icon?: string;
  selected: boolean;
  onPress: () => void;
}

/** A compact pill: a sub-category below the tiles, a category in the pinned bar. */
export function VibeSubChip({
  testID,
  label,
  icon,
  selected,
  onPress,
}: Readonly<VibeSubChipProps>) {
  const hasMark = Boolean(icon);
  return (
    <XStack
      hitSlop={hitSlopFor(32)}
      testID={testID}
      role="button"
      aria-label={label}
      aria-pressed={selected}
      accessibilityState={{ selected }}
      tabIndex={0}
      onPress={onPress}
      height={32}
      gap={8}
      paddingLeft={hasMark ? 6 : 14}
      paddingRight={12}
      alignItems="center"
      borderRadius={999}
      borderWidth={1}
      backgroundColor={selected ? '$primary' : '$surface'}
      borderColor={selected ? '$primary' : '$cardBorder'}
      pressStyle={PRESS_STYLE.control}
    >
      {hasMark ? (
        <VibeChipMark testID={`${testID}-icon`} icon={icon} selected={selected} size={SUB_CIRCLE} />
      ) : null}
      <Text fontSize={12.5} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
        {label}
      </Text>
    </XStack>
  );
}

/** The vibe row — top-level categories as icon tiles (with a leading "All");
 * the selected category's sub-categories appear as smaller pills directly
 * below. mWeb twin: HomeVibeChips. */
export function HomeVibeChips({
  categories,
  selectedId,
  onSelect,
  allIcon,
  darkIcons = NO_DARK_ICONS,
  action,
}: Readonly<HomeVibeChipsProps>) {
  const { t } = useTranslation();
  const hasCategories = categories.length > 0;
  if (!hasCategories && !action) return null;

  const activeCategory =
    categories.find((c) => c.id === selectedId || c.subs.some((s) => s.id === selectedId)) ?? null;
  const subs = activeCategory?.subs ?? [];

  return (
    <YStack gap={AIRY_SPACE.title}>
      {action ? (
        <XStack justifyContent="flex-end" paddingHorizontal={AIRY_SPACE.gutter}>
          {action}
        </XStack>
      ) : null}

      {hasCategories ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: AIRY_SPACE.title, paddingHorizontal: AIRY_SPACE.gutter }}
        >
          <VibeCategoryTab
            testID="vibe-chip-all"
            label={t('mweb.home.vibeAll')}
            icon={darkIcons.all(selectedId === '') ?? allIcon ?? undefined}
            fallback="apps"
            selected={selectedId === ''}
            onPress={() => onSelect('')}
          />
          {categories.map((category) => {
            const selected =
              category.id === selectedId || category.subs.some((s) => s.id === selectedId);
            return (
              <VibeCategoryTab
                key={category.id}
                testID={`vibe-chip-${category.id}`}
                label={category.name}
                icon={darkIcons.of(category.id, selected) ?? category.icon}
                selected={selected}
                onPress={() => onSelect(category.id === selectedId ? '' : category.id)}
              />
            );
          })}
        </ScrollView>
      ) : null}

      {activeCategory && subs.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: AIRY_SPACE.gutter }}
        >
          <VibeSubChip
            testID={`vibe-sub-all-${activeCategory.id}`}
            label={t('mweb.home.vibeAllOf', { vars: { name: activeCategory.name } })}
            selected={selectedId === activeCategory.id}
            onPress={() => onSelect(activeCategory.id)}
          />
          {subs.map((sub) => (
            <VibeSubChip
              key={sub.id}
              testID={`vibe-sub-${sub.id}`}
              label={sub.name}
              icon={darkIcons.of(sub.id) ?? sub.icon}
              selected={selectedId === sub.id}
              onPress={() => onSelect(selectedId === sub.id ? activeCategory.id : sub.id)}
            />
          ))}
        </ScrollView>
      )}
    </YStack>
  );
}
