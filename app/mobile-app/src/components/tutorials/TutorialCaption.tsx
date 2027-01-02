import { ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialItem } from '@/hooks/useTutorialFeed';
import { TutorialGlass } from './TutorialGlass';
import { hitSlopFor } from '@/utils/hit-slop';

/** How tall an opened description may grow before it scrolls inside itself. */
const OPEN_TEXT_MAX = 160;

function WatchedBadge() {
  const { t } = useTranslation();
  const onSuccess = useTheme().onSuccess?.val as string;
  return (
    <XStack
      testID="tutorial-watched-badge"
      aria-label={t('mweb.tutorials.watchedA11y')}
      alignItems="center"
      gap={4}
      paddingHorizontal={10}
      paddingVertical={4}
      borderRadius={999}
      backgroundColor="$success"
    >
      <MaterialIcons name="check-circle" size={14} color={onSuccess} />
      <Text fontSize={12} fontWeight="600" color="$onSuccess">
        {t('mweb.tutorials.watched')}
      </Text>
    </XStack>
  );
}

function TopicChip({ label }: Readonly<{ label: string }>) {
  return (
    <XStack paddingHorizontal={10} paddingVertical={4} borderRadius={999} backgroundColor="$soft">
      <Text fontSize={12} fontWeight="600" color="$color">
        {label}
      </Text>
    </XStack>
  );
}

interface Props {
  item: TutorialItem;
  topicLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The video's text on a dark panel, readable over any frame. The arrow makes it
 * small (the title on one line) or opens it: topic, whole title and description.
 * mWeb twin: LearningCaption.
 */
export function TutorialCaption({ item, topicLabel, open, onOpenChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  return (
    <YStack flex={1} padding={12} paddingVertical={open ? 12 : 4} gap={8}>
      <TutorialGlass radius={16} />
      {open && (topicLabel || item.watched_by_me) ? (
        <XStack gap={8} flexWrap="wrap" alignItems="center">
          {topicLabel ? <TopicChip label={topicLabel} /> : null}
          {item.watched_by_me ? <WatchedBadge /> : null}
        </XStack>
      ) : null}
      <XStack
        hitSlop={hitSlopFor(40)}
        testID={`tutorial-more-text-${item.id}`}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={`${item.title}, ${open ? t('mweb.tutorials.showLess') : t('mweb.tutorials.showMore')}`}
        onPress={() => onOpenChange(!open)}
        pressStyle={PRESS_STYLE.control}
        minHeight={40}
        gap={8}
        alignItems="center"
      >
        <Text
          flex={1}
          fontSize={open ? 18 : 15}
          fontWeight="700"
          color="$color"
          numberOfLines={open ? undefined : 1}
        >
          {item.title}
        </Text>
        <MaterialIcons
          name={open ? 'keyboard-arrow-down' : 'keyboard-arrow-up'}
          size={28}
          color={color}
        />
      </XStack>
      {open && item.description ? (
        <ScrollView style={{ flexGrow: 0, maxHeight: OPEN_TEXT_MAX }}>
          <Text fontSize={14} lineHeight={20} color="$color">
            {item.description}
          </Text>
        </ScrollView>
      ) : null}
    </YStack>
  );
}
