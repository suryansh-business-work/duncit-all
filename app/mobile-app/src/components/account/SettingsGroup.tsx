import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';

/** A titled card of settings rows. mWeb twin: account-page/SettingsGroup. */
export function SettingsGroup({
  title,
  children,
}: Readonly<{ title?: string; children: ReactNode }>) {
  return (
    <YStack gap={8} paddingTop={title ? 8 : 0}>
      {title ? (
        <Text role="heading" fontSize={13} fontWeight="700" color="$muted" paddingHorizontal={16}>
          {title}
        </Text>
      ) : null}
      <YStack backgroundColor="$surface" borderRadius={20} paddingVertical={4} overflow="hidden">
        {children}
      </YStack>
    </YStack>
  );
}
