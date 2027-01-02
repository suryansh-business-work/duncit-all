import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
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
    <YStack gap={spacing.cardGap} testID="studio-apply-steps">
      {STEPS.map((step, index) => (
        <RiseItem key={step.title} index={index}>
          <XStack
            gap={spacing.md}
            padding={spacing.card}
            alignItems="center"
            borderRadius={radii.lg}
            borderWidth={1}
            borderColor="$cardBorder"
            backgroundColor="$surface"
          >
            <AppImage
              source={pictures[index % pictures.length]}
              style={{ width: PICTURE_SIZE, height: PICTURE_SIZE, borderRadius: radii.xs }}
            />
            <YStack flex={1} gap={spacing.xs}>
              <Text fontSize={15} fontWeight="700" color="$color">
                {`${index + 1}. ${t(step.title)}`}
              </Text>
              <Text fontSize={13} color="$muted">
                {t(step.body)}
              </Text>
            </YStack>
          </XStack>
        </RiseItem>
      ))}
    </YStack>
  );
}
