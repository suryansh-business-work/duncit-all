import { useState } from 'react';
import { ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialItem } from '@/hooks/useTutorialFeed';

/** How tall an opened description may grow before it scrolls inside itself. */
const OPEN_TEXT_MAX = 200;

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

/** The video's topic, title and description. The description opens on "More". mWeb twin: LearningCaption. */
export function TutorialCaption({
  item,
  topicLabel,
}: Readonly<{ item: TutorialItem; topicLabel: string }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <YStack flex={1} gap={6}>
      <XStack gap={8} flexWrap="wrap" alignItems="center">
        {topicLabel ? (
          <XStack
            paddingHorizontal={10}
            paddingVertical={4}
            borderRadius={999}
            backgroundColor="$soft"
          >
            <Text fontSize={12} fontWeight="600" color="$color">
              {topicLabel}
            </Text>
          </XStack>
        ) : null}
        {item.watched_by_me ? <WatchedBadge /> : null}
      </XStack>
      <Text role="heading" fontSize={18} fontWeight="700" color="$color" numberOfLines={2}>
        {item.title}
      </Text>
      {item.description ? (
        <YStack>
          {open ? (
            <ScrollView style={{ maxHeight: OPEN_TEXT_MAX }}>
              <Text fontSize={14} color="$color">
                {item.description}
              </Text>
            </ScrollView>
          ) : (
            <Text fontSize={14} color="$color" numberOfLines={2}>
              {item.description}
            </Text>
          )}
          <Text
            testID={`tutorial-more-text-${item.id}`}
            role="button"
            tabIndex={0}
            aria-expanded={open}
            onPress={() => setOpen((shown) => !shown)}
            hitSlop={10}
            fontSize={13}
            fontWeight="600"
            color="$color"
            paddingVertical={4}
          >
            {open ? t('mweb.tutorials.showLess') : t('mweb.tutorials.showMore')}
          </Text>
        </YStack>
      ) : null}
    </YStack>
  );
}
