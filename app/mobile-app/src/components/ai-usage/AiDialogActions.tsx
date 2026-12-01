import { XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';

interface Action {
  label: string;
  onPress: () => void;
  testID: string;
  loading?: boolean;
}

interface Props {
  secondary: Action;
  primary: Action;
}

/** The two buttons pinned under an AI dialog: the way back and the way on. */
export function AiDialogActions({ secondary, primary }: Readonly<Props>) {
  return (
    <XStack gap={10}>
      <YStack flex={1}>
        <DuncitButton
          testID={secondary.testID}
          label={secondary.label}
          onPress={secondary.onPress}
          variant="ghost"
          tone="neutral"
          fullWidth
          disabled={primary.loading}
        />
      </YStack>
      <YStack flex={1}>
        <DuncitButton
          testID={primary.testID}
          label={primary.label}
          onPress={primary.onPress}
          fullWidth
          disabled={primary.loading}
          loading={primary.loading}
        />
      </YStack>
    </XStack>
  );
}
