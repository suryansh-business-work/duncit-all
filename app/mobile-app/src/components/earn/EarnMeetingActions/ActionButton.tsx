import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { hitSlopFor } from '@/utils/hit-slop';

interface ActionButtonProps {
  label: string;
  /** The leading glyph — the same one mWeb's EarnMeetingActions shows. */
  icon: 'event-repeat' | 'event-busy';
  danger?: boolean;
  testID: string;
  onPress: () => void;
  /** A tall full-width pill: soft for the ordinary action, outlined for danger. */
  stacked?: boolean;
}

/** A stacked button that is not the dangerous one is filled, not outlined. */
const borderFor = (danger: boolean, stacked: boolean) => {
  if (danger) return '$danger';
  return stacked ? '$soft' : '$primary';
};

/** Outlined pill used for the reschedule / cancel meeting actions. */
export function ActionButton({
  label,
  icon,
  danger = false,
  testID,
  onPress,
  stacked = false,
}: Readonly<ActionButtonProps>) {
  const { primary, danger: dangerInk } = useThemeColors();
  return (
    <XStack
      hitSlop={hitSlopFor(36)}
      testID={testID}
      tabIndex={0}
      role="button"
      aria-label={label}
      onPress={onPress}
      alignItems="center"
      justifyContent="center"
      gap={6}
      height={stacked ? 52 : 36}
      paddingHorizontal={14}
      borderRadius={999}
      borderWidth={1}
      borderColor={borderFor(danger, stacked)}
      backgroundColor={stacked && !danger ? '$soft' : 'transparent'}
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name={icon} size={16} color={danger ? dangerInk : primary} />
      <Text fontSize={13} fontWeight="600" color={danger ? '$danger' : '$accent'}>
        {label}
      </Text>
    </XStack>
  );
}
