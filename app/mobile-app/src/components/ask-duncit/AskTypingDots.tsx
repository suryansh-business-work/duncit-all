import { Animated } from 'react-native';
import { XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useDotHop } from './askMotion';

const DOT = 6;

function Dot({ index, color }: Readonly<{ index: number; color: string }>) {
  const style = useDotHop(index);
  return (
    <Animated.View
      style={[{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: color }, style]}
    />
  );
}

/**
 * The assistant is working: three dots taking turns to hop. Decorative only;
 * the words beside them are what a screen reader hears. Twin of mWeb's
 * TypingDots.
 */
export function AskTypingDots() {
  const { primary } = useThemeColors();
  return (
    <XStack
      testID="ask-duncit-typing"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      gap={4}
      alignItems="center"
      minHeight={16}
    >
      <Dot index={0} color={primary} />
      <Dot index={1} color={primary} />
      <Dot index={2} color={primary} />
    </XStack>
  );
}
