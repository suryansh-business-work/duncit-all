import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { CREATE_POD_STEP_COUNT } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { stepSubtitleKey, stepTitleKey } from './create-pod.form';
import { AiMonitorChip } from './AiMonitorChip';
import { PodGuidelinesDialog } from './PodGuidelinesDialog';
import { StepProgress } from './StepProgress';

interface Props {
  step: number;
  /** Where & when is "Meeting Time & Medium" for a virtual pod. */
  podMode?: string | null;
  /** Money without a venue offer is only the ticket, and its line says so. */
  sendsOffer: boolean;
  /** Opens an earlier step from its bar. */
  onJump: (target: number) => void;
}

const STEPS = Array.from({ length: CREATE_POD_STEP_COUNT }, (_, index) => index);

/** The stepper header: the step track (StepProgress — done steps go back), the
 * step title with the "AI monitoring" chip (opens the guidelines dialog), and
 * the line under it. mWeb twin: StepHero. */
export function StepHeader({ step, podMode, sendsOffer, onJump }: Readonly<Props>) {
  const [guideOpen, setGuideOpen] = useState(false);
  const { t } = useTranslation();
  const titleKey = stepTitleKey(step, podMode);
  const subtitleKey = stepSubtitleKey(step, podMode, sendsOffer);
  return (
    <YStack gap={14}>
      <StepProgress
        step={step}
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
            {titleKey ? t(titleKey) : ''}
          </Text>
          <AiMonitorChip onPress={() => setGuideOpen(true)} />
        </XStack>
        {subtitleKey ? (
          <Text testID="create-pod-step-subtitle" fontSize={13} color="$muted">
            {t(subtitleKey)}
          </Text>
        ) : null}
      </YStack>
      <PodGuidelinesDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </YStack>
  );
}
