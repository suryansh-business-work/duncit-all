import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { POS_MAX_QTY } from '@duncit/venue-food/pos';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  value: number;
  onChange: (qty: number) => void;
  /** What the count is of, for a screen reader ("Cappuccino"). */
  name: string;
  testID: string;
  /** The lowest it goes; 0 lets − take the line off. */
  min?: number;
  /** The highest it goes: a line's most, unless it counts something else. */
  max?: number;
  /** In a sheet: − at one edge, + at the other, the count large between them. */
  spread?: boolean;
}

function StepButton({
  icon,
  label,
  testID,
  disabled,
  onPress,
}: Readonly<{
  icon: 'remove' | 'add';
  label: string;
  testID: string;
  disabled: boolean;
  onPress: () => void;
}>) {
  const { color } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      tabIndex={0}
      onPress={disabled ? undefined : onPress}
      pressStyle={PRESS_STYLE.control}
      opacity={disabled ? 0.4 : 1}
      width={44}
      height={44}
      borderRadius={999}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$soft"
    >
      <MaterialIcons name={icon} size={22} color={color} />
    </XStack>
  );
}

/** − count +, with big round buttons. */
export function QtyStepper({
  value,
  onChange,
  name,
  testID,
  min = 0,
  max = POS_MAX_QTY,
  spread = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack
      alignItems="center"
      justifyContent={spread ? 'space-between' : 'flex-start'}
      gap={8}
      testID={testID}
    >
      <StepButton
        icon="remove"
        testID={`${testID}-less`}
        label={t('venueSmartPos.qty.less', { vars: { name } })}
        disabled={value <= min}
        onPress={() => onChange(value - 1)}
      />
      <Text
        minWidth={28}
        textAlign="center"
        fontSize={spread ? 28 : 17}
        fontWeight="700"
        color="$color"
        aria-live="polite"
      >
        {value}
      </Text>
      <StepButton
        icon="add"
        testID={`${testID}-more`}
        label={t('venueSmartPos.qty.more', { vars: { name } })}
        disabled={value >= max}
        onPress={() => onChange(value + 1)}
      />
    </XStack>
  );
}
