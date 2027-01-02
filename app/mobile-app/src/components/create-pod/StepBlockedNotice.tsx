import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { TOUCH_TARGET } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { Nudge } from './motion';

interface StepperNoticeProps {
  /** Fields on this step still failing after a blocked Next (0 = none). */
  count: number;
  signal: number;
  onShow: () => void;
  /** Create Pod is held because the price does not cover the costs (last step only). */
  publishBlocked: boolean;
  /** The step where the price is set, named on its button. */
  priceStepName: string;
  onFixPrice: () => void;
}

/** The footer's notice for the stepper: the details a blocked Next is waiting
 * on, else — on the last step — why Create Pod is greyed out, else nothing.
 * mWeb twin: StepBlockedNotice's StepperNotice. */
export function StepperNotice({
  count,
  signal,
  onShow,
  publishBlocked,
  priceStepName,
  onFixPrice,
}: Readonly<StepperNoticeProps>) {
  const { t } = useTranslation();
  if (count > 0) {
    return (
      <StepBlockedNotice
        testID="create-pod-step-blocked"
        message={t('mweb.createPod.stepBlocked', { count })}
        actionLabel={t('mweb.createPod.stepBlockedShow')}
        onAction={onShow}
        signal={signal}
      />
    );
  }
  if (!publishBlocked) return null;
  return (
    <StepBlockedNotice
      testID="create-pod-publish-blocked"
      message={t('mweb.createPod.publishBlocked')}
      actionLabel={t('mweb.createPod.stepGoBack', { vars: { step: priceStepName } })}
      onAction={onFixPrice}
      signal={0}
    />
  );
}

interface Props {
  /** What is in the way, in a sentence. */
  message: string;
  /** The button that takes the host to it. */
  actionLabel: string;
  onAction: () => void;
  /** Changes each time Next is pressed while blocked: re-announces and nudges. */
  signal: number;
  testID: string;
}

/** One line above the footer's buttons saying why the step cannot go on yet,
 * with a button to the fix. It sits by the Next the host just pressed, so it is
 * seen without scrolling; it is a live alert, so a screen reader hears it, and
 * it nudges once on each blocked press after the first. Danger ink on the
 * surface, never on a red fill, so it keeps AA contrast in both modes. */
export function StepBlockedNotice({
  message,
  actionLabel,
  onAction,
  signal,
  testID,
}: Readonly<Props>) {
  const { danger } = useThemeColors();
  return (
    <Nudge signal={signal > 1 ? signal : 0}>
      <XStack testID={testID} alignItems="center" flexWrap="wrap" gap={8} minHeight={TOUCH_TARGET}>
        <MaterialIcons name="error-outline" size={20} color={danger} />
        <Text
          role="alert"
          flexGrow={1}
          flexShrink={1}
          flexBasis={160}
          fontSize={13}
          fontWeight="600"
          color="$danger"
        >
          {message}
        </Text>
        <DuncitButton
          testID={`${testID}-action`}
          label={actionLabel}
          onPress={onAction}
          variant="ghost"
          tone="primary"
          size="md"
        />
      </XStack>
    </Nudge>
  );
}
