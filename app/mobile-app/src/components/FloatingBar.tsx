import type { ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { YStack } from 'tamagui';
import { dock, spacing } from '@duncit/auth-tokens';

const SHADOW_OFFSET = { width: 0, height: 8 };

/** The bottom menu's floating, rounded surface, which every bottom action bar
 * shares (FloatingDock draws the menu with it). mWeb twin: floatingSurfaceSx. */
export const FLOATING_SURFACE = {
  borderRadius: dock.radius,
  borderWidth: 1,
  borderColor: '$borderColor',
  backgroundColor: '$surface',
  shadowColor: '#000000',
  shadowOpacity: 0.18,
  shadowRadius: 16,
  shadowOffset: SHADOW_OFFSET,
  elevation: 8,
} as const;

interface Props {
  children: ReactNode;
  testID: string;
  /** Reports the room the bar takes, the gap and the safe area included, so
   * what scrolls behind it can reserve exactly that much. */
  onLayout?: (event: LayoutChangeEvent) => void;
}

/** A screen's bottom actions, floating over the foot of its parent. */
export function FloatingBar({ children, testID, onLayout }: Readonly<Props>) {
  return (
    <YStack
      position="absolute"
      left={0}
      right={0}
      bottom={0}
      pointerEvents="box-none"
      onLayout={onLayout}
    >
      <SafeAreaView edges={['bottom']} pointerEvents="box-none">
        <YStack paddingHorizontal={dock.inset} paddingBottom={dock.gap} pointerEvents="box-none">
          <YStack testID={testID} padding={spacing.md} {...FLOATING_SURFACE}>
            {children}
          </YStack>
        </YStack>
      </SafeAreaView>
    </YStack>
  );
}
