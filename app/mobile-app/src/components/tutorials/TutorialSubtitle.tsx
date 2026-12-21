import { Text, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import { TutorialGlass } from './TutorialGlass';

interface Props {
  id: string;
  /** The subtitle at the playhead; null between lines. */
  line: string | null;
}

/**
 * The subtitle, at the bottom of the video right above its controls. A polite
 * live region, so a screen reader reads each new line without cutting into what
 * it is saying. Its two lines keep their room, so nothing above them jumps.
 * mWeb twin: LearningSubtitle.
 */
export function TutorialSubtitle({ id, line }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID={`tutorial-subtitle-${id}`}
      accessibilityLiveRegion="polite"
      aria-label={t('mweb.tutorials.captions')}
      alignItems="center"
      justifyContent="flex-end"
      minHeight={48}
      pointerEvents="none"
    >
      {line ? (
        <YStack paddingHorizontal={10} paddingVertical={3}>
          <TutorialGlass radius={8} />
          <Text fontSize={15} lineHeight={21} fontWeight="600" color="$color" textAlign="center">
            {line}
          </Text>
        </YStack>
      ) : null}
    </YStack>
  );
}
