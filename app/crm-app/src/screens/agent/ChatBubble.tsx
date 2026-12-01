import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { SURFACE } from '@/components/surface';
import { MOBILE, RADII } from '@/constants/design';

interface Props {
  /** The person's own turn, on the right in the accent; otherwise the answer, on the left. */
  mine: boolean;
  children: ReactNode;
  testID?: string;
}

/** One turn of a chat, as Ask AI on a lead draws them. */
export function ChatBubble({ mine, children, testID }: Readonly<Props>) {
  const theme = useTheme();
  return (
    <XStack
      gap="$2"
      alignItems="flex-start"
      flexDirection={mine ? 'row-reverse' : 'row'}
      testID={testID}
    >
      <MaterialIcons
        name={mine ? 'person' : 'smart-toy'}
        size={MOBILE.icon}
        color={mine ? theme.accentText?.val : theme.info?.val}
        accessibilityElementsHidden
      />
      <YStack maxWidth="85%" flexShrink={1}>
        {mine ? (
          <YStack
            backgroundColor="$primary"
            borderRadius={RADII.lg}
            paddingHorizontal="$3"
            paddingVertical="$2"
          >
            <Text color="$onPrimary">{children}</Text>
          </YStack>
        ) : (
          <YStack {...SURFACE} gap="$2">
            {children}
          </YStack>
        )}
      </YStack>
    </XStack>
  );
}
