import { Text, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** One count beside the profile photo; a button when it opens a list. */
export function ProfileStat({
  value,
  label,
  onPress,
  testID,
}: Readonly<{ value: number; label: string; onPress?: () => void; testID: string }>) {
  return (
    <YStack
      testID={testID}
      role={onPress ? 'button' : undefined}
      aria-label={onPress ? `${value} ${label}` : undefined}
      tabIndex={onPress ? 0 : undefined}
      onPress={onPress}
      alignItems="center"
      flex={1}
      flexBasis={0}
      paddingVertical={8}
      pressStyle={onPress ? PRESS_STYLE.row : undefined}
    >
      <Text fontSize={18} lineHeight={20} fontWeight="700" color="$color">
        {value}
      </Text>
      <Text fontSize={12} lineHeight={20} color="$muted" numberOfLines={1}>
        {label}
      </Text>
    </YStack>
  );
}
