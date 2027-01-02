import { YStack } from 'tamagui';
import type { AutoPodLabels } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';

interface HostClaimFooterProps {
  labels: AutoPodLabels;
  disabled: boolean;
  onClose: () => void;
  onAssign: () => void;
}

/** "Assign Myself" over Cancel, across the width — the sheet's footer. */
export function HostClaimFooter({
  labels,
  disabled,
  onClose,
  onAssign,
}: Readonly<HostClaimFooterProps>) {
  return (
    <YStack gap={8}>
      <DuncitButton
        testID="auto-pod-assign-confirm"
        label={labels.assignMyselfCta}
        onPress={onAssign}
        disabled={disabled}
        fullWidth
      />
      <DuncitButton
        testID="auto-pod-assign-cancel"
        label={labels.dismiss}
        onPress={onClose}
        variant="outline"
        tone="neutral"
        fullWidth
      />
    </YStack>
  );
}
