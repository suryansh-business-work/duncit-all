import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import type { BookingStep } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { RiseItem } from '@/animations/RiseItem';

const ICONS: Record<BookingStep['key'], ComponentProps<typeof MaterialIcons>['name']> = {
  pick: 'touch-app',
  book: 'credit-card',
  ticket: 'confirmation-number',
  enjoy: 'celebration',
};

/** The steps as a line from top to bottom: one icon each, joined by a thread. mWeb twin: BookingSteps. */
export function BookingSteps({ steps }: Readonly<{ steps: BookingStep[] }>) {
  const { onPrimary } = useThemeColors();
  return (
    <YStack>
      {steps.map((step, index) => (
        <RiseItem key={step.key} index={index}>
          <XStack gap={16}>
            <YStack alignItems="center">
              <YStack
                width={48}
                height={48}
                borderRadius={24}
                backgroundColor="$primary"
                alignItems="center"
                justifyContent="center"
              >
                <MaterialIcons name={ICONS[step.key]} size={24} color={onPrimary} />
              </YStack>
              {index < steps.length - 1 ? (
                <YStack flex={1} width={2} backgroundColor="$cardBorder" />
              ) : null}
            </YStack>
            <YStack flex={1} paddingBottom={24} gap={2}>
              <Text role="heading" fontSize={16} fontWeight="700" color="$color">
                {step.title}
              </Text>
              <Text fontSize={14} lineHeight={20} color="$muted">
                {step.text}
              </Text>
            </YStack>
          </XStack>
        </RiseItem>
      ))}
    </YStack>
  );
}
