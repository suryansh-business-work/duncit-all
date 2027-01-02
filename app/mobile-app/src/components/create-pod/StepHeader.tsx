import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import {
  CREATE_POD_SCREEN_STEP,
  CREATE_POD_STEP_COUNT,
  createPodScreenCopy,
  createPodStepFill,
  type CreatePodScreen,
} from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { stepTitleKey } from './create-pod.form';
import { AiMonitorChip } from './AiMonitorChip';
import { PodGuidelinesDialog } from './PodGuidelinesDialog';
import { StepProgress } from './StepProgress';

interface Props {
  screen: CreatePodScreen;
  /** Where & when is "Meeting Time & Medium" for a virtual pod. */
  podMode?: string | null;
  /** A pod without a venue offer walks no Offer screen, so Money fills at once. */
  sendsOffer: boolean;
  /** At the host's own venue the venue screen asks for theirs. */
  ownVenue?: boolean;
  /** Opens an earlier step from its bar. */
  onJump: (target: number) => void;
}

const STEPS = Array.from({ length: CREATE_POD_STEP_COUNT }, (_, index) => index);

/** The stepper header: the step track (StepProgress — done steps go back), the
 * screen's title with the "AI monitoring" chip (opens the guidelines dialog),
 * and the line under it. mWeb twin: StepHero. */
export function StepHeader({ screen, podMode, sendsOffer, ownVenue, onJump }: Readonly<Props>) {
  const [guideOpen, setGuideOpen] = useState(false);
  const { t } = useTranslation();
  const step = CREATE_POD_SCREEN_STEP[screen];
  const copy = createPodScreenCopy(screen, podMode, ownVenue);
  return (
    <YStack gap={14}>
      <StepProgress
        step={step}
        fill={createPodStepFill(screen, sendsOffer)}
        names={STEPS.map((index) => t(stepTitleKey(index, podMode)))}
        onJump={onJump}
      />
      <YStack gap={4}>
        <XStack alignItems="center" justifyContent="space-between" gap={8}>
          <Text
            testID="create-pod-step-title"
            role="heading"
            flex={1}
            fontSize={20}
            fontWeight="600"
            color="$color"
          >
            {t(copy.title)}
          </Text>
          <AiMonitorChip onPress={() => setGuideOpen(true)} />
        </XStack>
        <Text testID="create-pod-step-subtitle" fontSize={13} color="$muted">
          {t(copy.hint)}
        </Text>
      </YStack>
      <PodGuidelinesDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </YStack>
  );
}
