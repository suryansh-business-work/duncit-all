import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** One flagged issue, resolved to the step the host must fix it on. */
export interface BlockedViolation {
  id: string;
  message: string;
  type: string;
  stepIndex: number;
  stepTitle: string;
}

interface Props {
  violations: BlockedViolation[];
  /** What was refused, in the caller's words; the pod's unless given. */
  description?: string;
  onJump: (stepIndex: number) => void;
  onClose: () => void;
}

/** Shown when the AI + rules preflight blocks publishing: lists what to fix and
 * links each issue to the step it lives on (tap → jump there).
 *
 * On {@link DuncitDialog} because the preflight can flag many violations at
 * once: with no cap and no scroller, the Close button was pushed off the bottom
 * and the dialog could only be dismissed with the hardware back button. */
export function ModerationBlockedDialog({
  violations,
  description,
  onJump,
  onClose,
}: Readonly<Props>) {
  const { primary } = useThemeColors();
  const { t } = useTranslation();
  const close = t('mweb.auth.close');

  const footer = (
    <DuncitButton
      testID="moderation-blocked-close"
      label={close}
      onPress={onClose}
      variant="soft"
      tone="neutral"
      size="lg"
      fullWidth
    />
  );

  return (
    <DuncitDialog
      open={violations.length > 0}
      onClose={onClose}
      testID="moderation-blocked-dialog"
      variant="center"
      title={t('mweb.createPod.moderationTitle')}
      subtitle={description ?? t('mweb.createPod.moderationDescription')}
      closeLabel={close}
      showCloseButton={false}
      footer={footer}
    >
      <YStack gap={10}>
        {violations.map((violation) => {
          const fixIn = t('mweb.createPod.moderationFixIn', {
            vars: { step: violation.stepTitle },
          });
          return (
            <YStack
              key={violation.id}
              gap={6}
              backgroundColor="$surface"
              borderRadius={16}
              padding={14}
            >
              <Text fontSize={14} fontWeight="600" color="$color">
                {violation.message}
              </Text>
              <XStack
                testID={`moderation-fix-${violation.id}`}
                tabIndex={0}
                role="button"
                aria-label={fixIn}
                onPress={() => onJump(violation.stepIndex)}
                alignSelf="flex-start"
                alignItems="center"
                gap={4}
                pressStyle={PRESS_STYLE.row}
              >
                <MaterialIcons name="arrow-forward" size={14} color={primary} />
                <Text fontSize={13} fontWeight="600" color="$accent">
                  {fixIn}
                </Text>
              </XStack>
            </YStack>
          );
        })}
      </YStack>
    </DuncitDialog>
  );
}
