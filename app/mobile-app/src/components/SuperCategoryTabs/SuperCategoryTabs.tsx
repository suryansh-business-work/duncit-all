import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { Skeleton } from '@/components/Skeleton';
import { UI_RADIUS, UI_SIZE, UI_SPACE } from '@/components/ui-standard';
import { useSuperCategories } from '@/hooks/useSuperCategories';
import { useThemeColors } from '@/hooks/useThemeColors';

import { SuperCategoryHeading } from './SuperCategoryHeading';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** The glyph when the admin set no icon: a paw for a pet category, people otherwise. */
const fallbackGlyph = (slug: string) => (slug.includes('pet') ? 'pets' : 'groups');

/**
 * Super-category switch — "For You" / "For Your Pet" — as a segmented pill:
 * a `$surface` track with one equal segment per super category, the selected
 * one filled with the accent — the Home standard's compact 44px switch, each segment
 * led by its icon. Tamagui twin of mWeb's SuperCategoryTabs; names and icons
 * stay admin-managed, and like mWeb there is no "All" tab. `large` is Home's: the
 * names alone, big, as its page heading (SuperCategoryHeading).
 */
export function SuperCategoryTabs({ large = false }: Readonly<{ large?: boolean }>) {
  const { superCats, selectedSlug, select, isLoading } = useSuperCategories();
  const { color, onPrimary } = useThemeColors();

  if (isLoading && superCats.length === 0) {
    return (
      <XStack paddingHorizontal={16} paddingBottom={12}>
        <Skeleton width="100%" height={UI_SIZE.segmented} radius={UI_RADIUS.pill} />
      </XStack>
    );
  }
  if (superCats.length === 0) return null;
  if (large) {
    return <SuperCategoryHeading items={superCats} selectedSlug={selectedSlug} onSelect={select} />;
  }

  return (
    <XStack
      testID="super-cat-tabs"
      role="tablist"
      marginHorizontal={UI_SPACE.gutter}
      marginBottom={UI_SPACE.cluster}
      height={UI_SIZE.segmented}
      padding={4}
      gap={4}
      borderRadius={999}
      backgroundColor="$surface"
      borderWidth={1}
      borderColor="$cardBorder"
    >
      {superCats.map((cat) => {
        const selected = selectedSlug === cat.slug;
        return (
          <XStack
            key={cat.id}
            testID={`super-cat-${cat.slug}`}
            // Selected tab, not a pressed button: `aria-selected` is the state a
            // native screen reader actually announces.
            role="tab"
            aria-label={cat.name}
            aria-selected={selected}
            tabIndex={0}
            onPress={() => select(cat.slug)}
            flex={1}
            minWidth={0}
            alignItems="center"
            justifyContent="center"
            gap={10}
            paddingHorizontal={12}
            borderRadius={999}
            backgroundColor={selected ? '$primary' : 'transparent'}
            pressStyle={PRESS_STYLE.control}
          >
            {cat.icon ? (
              <Text fontSize={18}>{cat.icon}</Text>
            ) : (
              <MaterialIcons
                testID={`super-cat-${cat.slug}-icon`}
                name={fallbackGlyph(cat.slug)}
                size={22}
                color={selected ? onPrimary : color}
              />
            )}
            <Text
              flexShrink={1}
              numberOfLines={1}
              fontSize={16}
              fontWeight="600"
              color={selected ? '$onPrimary' : '$color'}
            >
              {cat.name}
            </Text>
          </XStack>
        );
      })}
    </XStack>
  );
}
