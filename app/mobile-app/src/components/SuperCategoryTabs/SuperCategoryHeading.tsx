import { ScrollView } from 'react-native';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AIRY_SPACE } from '@/components/ui-standard';

interface Props {
  items: readonly { id: string; slug: string; name: string }[];
  selectedSlug: string;
  onSelect: (slug: string) => void;
}

/**
 * Home's super-category switch: the names side by side as the page's big
 * heading, the one you are in bright and the others quiet. Scrolls when the
 * names outgrow the screen. mWeb twin: app-header/SuperCategoryHeading.
 */
export function SuperCategoryHeading({ items, selectedSlug, onSelect }: Readonly<Props>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: AIRY_SPACE.gutter }}
    >
      <XStack testID="super-cat-tabs" role="tablist" gap={24} paddingBottom={8}>
        {items.map((item) => {
          const selected = item.slug === selectedSlug;
          return (
            <XStack
              key={item.id}
              testID={`super-cat-${item.slug}`}
              role="tab"
              aria-label={item.name}
              aria-selected={selected}
              tabIndex={0}
              onPress={() => onSelect(item.slug)}
              height={48}
              alignItems="center"
              pressStyle={PRESS_STYLE.control}
            >
              <Text
                fontSize={24}
                lineHeight={32}
                fontWeight="700"
                letterSpacing={-0.4}
                color={selected ? '$color' : '$muted'}
              >
                {item.name}
              </Text>
            </XStack>
          );
        })}
      </XStack>
    </ScrollView>
  );
}
