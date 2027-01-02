import { XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';

interface Props {
  acceptLabel: string;
  declineLabel: string;
  busy: boolean;
  onAnswer: (accept: boolean) => void;
  testID: string;
}

/** The yes / no pair a received request (or a sent slot) is answered with. */
export function RespondButtons({
  acceptLabel,
  declineLabel,
  busy,
  onAnswer,
  testID,
}: Readonly<Props>) {
  return (
    <XStack gap={8} testID={testID}>
      <YStack flex={1}>
        <DuncitButton
          testID={`${testID}-decline`}
          label={declineLabel}
          onPress={() => onAnswer(false)}
          variant="outline"
          tone="neutral"
          disabled={busy}
          fullWidth
        />
      </YStack>
      <YStack flex={1}>
        <DuncitButton
          testID={`${testID}-accept`}
          label={acceptLabel}
          onPress={() => onAnswer(true)}
          disabled={busy}
          fullWidth
        />
      </YStack>
    </XStack>
  );
}
