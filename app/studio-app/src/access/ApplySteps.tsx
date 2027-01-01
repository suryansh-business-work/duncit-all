import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';

import { AppImage } from '@/components/AppImage';
import { useIntroSlides } from '@/screens/IntroScreen/useIntroSlides';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

const STEPS = [
  { title: 'studioApp.gate.stepAnswerTitle', body: 'studioApp.gate.stepAnswerBody' },
  { title: 'studioApp.gate.stepMeetTitle', body: 'studioApp.gate.stepMeetBody' },
  { title: 'studioApp.gate.stepOpenTitle', body: 'studioApp.gate.stepOpenBody' },
] as const;
const PICTURE_SIZE = 64;

/** What applying takes, in three steps, each beside one of this app's own pictures. */
export function ApplySteps() {
  const { t } = useStudioCopy();
  const pictures = useIntroSlides();
  return (
    <YStack gap={16} testID="studio-apply-steps">
      {STEPS.map((step, index) => (
        <XStack
          key={step.title}
          gap={16}
          padding={16}
          alignItems="center"
          borderRadius={radii.lg}
          borderWidth={1}
          borderColor="$cardBorder"
          backgroundColor="$surface"
        >
          <AppImage
            source={pictures[index % pictures.length]}
            style={{ width: PICTURE_SIZE, height: PICTURE_SIZE, borderRadius: radii.md }}
          />
          <YStack flex={1} gap={4}>
            <Text fontSize={15} fontWeight="700" color="$color">
              {`${index + 1}. ${t(step.title)}`}
            </Text>
            <Text fontSize={13} color="$muted">
              {t(step.body)}
            </Text>
          </YStack>
        </XStack>
      ))}
    </YStack>
  );
}
