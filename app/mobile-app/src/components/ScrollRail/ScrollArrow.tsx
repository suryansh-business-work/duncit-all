import { MaterialIcons } from '@expo/vector-icons';
import { View, YStack } from 'tamagui';
import { PRESS_STYLE, TOUCH_TARGET } from '@duncit/buttons-native';

const ARROW_SIZE = 32;

interface ScrollArrowProps {
  testID: string;
  direction: 'left' | 'right';
  label: string;
  visible: boolean;
  color: string;
  surface: string;
  onPress: () => void;
}

/** Hoisted to module scope (S6478) — the outer stretch-to-fill box centers a
 * fixed-size circle without depending on the row's card height. */
export function ScrollArrow({
  testID,
  direction,
  label,
  visible,
  color,
  surface,
  onPress,
}: Readonly<ScrollArrowProps>) {
  const hitSlop = Math.max(0, (TOUCH_TARGET - ARROW_SIZE) / 2);
  return (
    <YStack
      testID={testID}
      role="button"
      aria-label={label}
      aria-disabled={!visible}
      tabIndex={0}
      hitSlop={hitSlop}
      onPress={visible ? onPress : undefined}
      position="absolute"
      top={0}
      bottom={0}
      {...(direction === 'left' ? { left: 4 } : { right: 4 })}
      width={ARROW_SIZE}
      alignItems="center"
      justifyContent="center"
      opacity={visible ? 1 : 0}
      pointerEvents={visible ? 'auto' : 'none'}
      pressStyle={PRESS_STYLE.ghost}
      hoverStyle={PRESS_STYLE.ghost}
    >
      <View
        width={ARROW_SIZE}
        height={ARROW_SIZE}
        borderRadius={ARROW_SIZE / 2}
        alignItems="center"
        justifyContent="center"
        backgroundColor={surface}
        shadowColor="#000"
        shadowOpacity={0.15}
        shadowRadius={4}
        shadowOffset={{ width: 0, height: 2 }}
      >
        <MaterialIcons
          name={direction === 'left' ? 'chevron-left' : 'chevron-right'}
          size={20}
          color={color}
        />
      </View>
    </YStack>
  );
}
