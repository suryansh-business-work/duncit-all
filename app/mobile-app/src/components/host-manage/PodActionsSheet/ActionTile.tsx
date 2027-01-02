import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import type { ActionIconName } from '@/components/host-manage/ActionRow';

interface Props {
  testID: string;
  icon: ActionIconName;
  label: string;
  tint: string;
  disabled?: boolean;
  onPress: () => void;
}

/** An everyday action as a tile at the top of the sheet, two to a line. The
 * Tamagui twin of the ActionTile in @duncit/host-pod-actions. */
export function ActionTile({
  testID,
  icon,
  label,
  tint,
  disabled = false,
  onPress,
}: Readonly<Props>) {
  return (
    <YStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={disabled}
      onPress={disabled ? undefined : onPress}
      opacity={disabled ? 0.5 : 1}
      flexBasis="47%"
      flexGrow={1}
      minHeight={96}
      padding={16}
      gap={8}
      justifyContent="space-between"
      borderRadius={20}
      backgroundColor="$soft"
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name={icon} size={20} color={tint} />
      <Text fontSize={14} fontWeight="600" color="$color">
        {label}
      </Text>
    </YStack>
  );
}
