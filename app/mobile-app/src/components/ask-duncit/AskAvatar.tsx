import { MaterialIcons } from '@expo/vector-icons';
import type { AskOrbState } from '@duncit/utils';
import { YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { OrbView } from './OrbView';

const SIZE = 32;

/**
 * The small mark beside each of the assistant's answers. Only the answer being
 * thought about, written or read aloud is a living orb; one at rest is a still
 * mark, so a long chat draws nothing it does not need. Web twin: AssistantAvatar.
 */
export function AskAvatar({ state = null }: Readonly<{ state?: AskOrbState | null }>) {
  const { onPrimary } = useThemeColors();
  if (state) {
    return <OrbView state={state} size={SIZE} halo={false} testID="ask-duncit-avatar-orb" />;
  }
  return (
    <YStack
      width={SIZE}
      height={SIZE}
      flexShrink={0}
      borderRadius={SIZE / 2}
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
