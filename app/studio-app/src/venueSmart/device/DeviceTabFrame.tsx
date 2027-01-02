import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { AppBackground } from '@/components/AppBackground';
import { useBottomNavSpace } from '@/hooks/useBottomNavSpace';

/**
 * A device tab's frame: the app ground, the screen's heading, then its content
 * clear of the tab bar. No venue picker and no notifications bell: a device
 * serves one venue and has no account.
 */
export function DeviceTabFrame({
  testID,
  title,
  children,
}: Readonly<{ testID: string; title: string; children: ReactNode }>) {
  const bottom = useBottomNavSpace();
  return (
    <YStack flex={1} testID={testID}>
      <AppBackground />
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: spacing.lg,
            paddingHorizontal: spacing.screen,
            paddingBottom: bottom,
          }}
        >
          <RiseItem index={0}>
            <YStack gap={spacing.lg}>
              <Text role="heading" fontSize={24} fontWeight="700" color="$color">
                {title}
              </Text>
              {children}
            </YStack>
          </RiseItem>
        </ScrollView>
      </SafeAreaView>
    </YStack>
  );
}
