import { Text, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  id: string;
  /** The subtitle at the playhead; null between lines. */
  line: string | null;
}

/**
 * The subtitle over a tutorial. A polite live region, so a screen reader reads
 * each new line without cutting into what it is saying. mWeb twin: LearningSubtitle.
 */
export function TutorialSubtitle({ id, line }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID={`tutorial-subtitle-${id}`}
      accessibilityLiveRegion="polite"
      aria-label={t('mweb.tutorials.captions')}
      alignItems="center"
      minHeight={24}
      pointerEvents="none"
    >
      {line ? (
        <Text
          fontSize={15}
          lineHeight={21}
          color="$color"
          textAlign="center"
          backgroundColor="$background"
          opacity={0.9}
          paddingHorizontal={8}
          paddingVertical={2}
          borderRadius={6}
        >
          {line}
        </Text>
      ) : null}
    </YStack>
  );
}
