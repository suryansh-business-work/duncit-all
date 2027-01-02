import type { LayoutChangeEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
  /** Reports the room the bar takes, for the list under it. */
  onLayout: (event: LayoutChangeEvent) => void;
}

/** A desk's "add one" button, pinned under the list. mWeb twin: brand-studio-shared/DeskPrimaryAction. */
export function DeskPrimaryAction({
  label,
  onPress,
  disabled = false,
  testID,
  onLayout,
}: Readonly<Props>) {
  const { onPrimary } = useThemeColors();
  return (
    <PinnedBottomBar testID={`${testID}-bar`} onLayout={onLayout}>
      <YStack flex={1}>
        <DuncitButton
          label={label}
          icon={<MaterialIcons name="add" size={18} color={onPrimary} />}
          size="lg"
          fullWidth
          disabled={disabled}
          testID={testID}
          onPress={onPress}
        />
      </YStack>
    </PinnedBottomBar>
  );
}
