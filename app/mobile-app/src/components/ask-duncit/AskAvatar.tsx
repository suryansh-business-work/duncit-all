import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

/** The small mark beside each of the assistant's answers. Decorative. Web twin: AssistantAvatar. */
export function AskAvatar() {
  const { onPrimary } = useThemeColors();
  return (
    <YStack
      width={32}
      height={32}
      flexShrink={0}
      borderRadius={16}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$primary"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <MaterialIcons name="auto-awesome" size={18} color={onPrimary} />
    </YStack>
  );
}
