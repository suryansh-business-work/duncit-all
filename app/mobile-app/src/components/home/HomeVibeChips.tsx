import type { ReactNode } from 'react';
import { ScrollView, Text, XStack, YStack } from 'tamagui';

import { VibeCategoryTab, VibeChipMark } from '@/components/home/VibeCategoryTab';
import type { VibeCategory } from '@/hooks/useHomeFeed';
import type { CategoryLineIcons } from '@/hooks/useCategoryLineIcons';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface HomeVibeChipsProps {
  categories: VibeCategory[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** Admin-managed icon for the leading "All" chip (branding). */
  allIcon?: string | null;
  /** The one-colour line icons (useCategoryLineIcons); without them the pictures draw. */
  lineIcons?: CategoryLineIcons;
  /** Optional trailing slot above the chips (Home's filter now sits beside the search bar). */
  action?: ReactNode;
}

/** A sub-category pill's icon circle — smaller, to sit inside the 32px pill. */
const SUB_CIRCLE = 20;

const NO_LINE_ICONS: CategoryLineIcons = { of: () => undefined };

interface VibeSubChipProps {
  testID: string;
  label: string;
  /** Admin-set sub-category icon; the pill stays label-only without one. */
  icon?: string;
  lineIcon?: string;
  selected: boolean;
  onPress: () => void;
}

/** A small pill used for the sub-category row below the category chips. */
function VibeSubChip({
  testID,
  label,
  icon,
  lineIcon,
  selected,
  onPress,
}: Readonly<VibeSubChipProps>) {
  const hasMark = Boolean(lineIcon || icon);
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={label}
      aria-pressed={selected}
      accessibilityState={{ selected }}
      tabIndex={0}
      onPress={onPress}
      height={32}
      gap={6}
      paddingLeft={hasMark ? 6 : 14}
      paddingRight={14}
      alignItems="center"
      borderRadius={999}
      borderWidth={1}
      backgroundColor={selected ? '$primary' : '$surface'}
      borderColor={selected ? '$primary' : '$cardBorder'}
      pressStyle={PRESS_STYLE.control}
    >
      {hasMark ? (
        <VibeChipMark
          testID={`${testID}-icon`}
          icon={icon}
          lineIcon={lineIcon}
          selected={selected}
          size={SUB_CIRCLE}
        />
      ) : null}
      <Text fontSize={12.5} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
        {label}
      </Text>
    </XStack>
  );
}

/** The vibe row — top-level categories as icon pills (with a leading "All");
 * the selected category's sub-categories appear as smaller pills directly
 * below. mWeb twin: HomeVibeChips. */
export function HomeVibeChips({
  categories,
  selectedId,
  onSelect,
  allIcon,
  lineIcons = NO_LINE_ICONS,
  action,
}: Readonly<HomeVibeChipsProps>) {
  const { t } = useTranslation();
  const hasCategories = categories.length > 0;
  if (!hasCategories && !action) return null;

  const activeCategory =
    categories.find((c) => c.id === selectedId || c.subs.some((s) => s.id === selectedId)) ?? null;
  const subs = activeCategory?.subs ?? [];

  return (
    <YStack gap={10}>
      {action ? (
        <XStack justifyContent="flex-end" paddingHorizontal={16}>
          {action}
        </XStack>
      ) : null}

      {hasCategories ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
        >
          <VibeCategoryTab
            testID="vibe-chip-all"
            label={t('mweb.home.vibeAll')}
            icon={allIcon ?? undefined}
            lineIcon={lineIcons.all}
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
                icon={category.icon}
                lineIcon={lineIcons.of(category.id)}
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
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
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
              icon={sub.icon}
              lineIcon={lineIcons.of(sub.id)}
              selected={selectedId === sub.id}
              onPress={() => onSelect(selectedId === sub.id ? activeCategory.id : sub.id)}
            />
          ))}
        </ScrollView>
      )}
    </YStack>
  );
}
