import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { spacing } from '@duncit/auth-tokens';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  testID: string;
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  icon?: ComponentProps<typeof MaterialIcons>['name'];
  /** `selected` fills the pill — the chosen option of a choice row. */
  selected?: boolean;
  /** Set for an option of a choice row: it is announced as a radio. */
  radio?: boolean;
}

/**
 * The outlined pill the verification cards act through — the shape mWeb's MUI
 * cards draw (rule 27). Busy shows a spinner; busy or disabled ignores presses.
 */
export function KycPill({
  testID,
  label,
  onPress,
  busy = false,
  disabled = false,
  icon,
  selected = false,
  radio = false,
}: Readonly<Props>) {
  const { primary } = useThemeColors();
  const inert = busy || disabled;
  return (
    <XStack
      testID={testID}
      tabIndex={0}
      role={radio ? 'radio' : 'button'}
      aria-label={label}
      aria-disabled={inert}
      aria-checked={radio ? selected : undefined}
      onPress={inert ? undefined : onPress}
      alignItems="center"
      gap={spacing.sm}
      paddingHorizontal={16}
      height={44}
      borderRadius={999}
      borderWidth={1}
      borderColor="$primary"
      backgroundColor={selected ? '$primary' : 'transparent'}
      opacity={inert ? 0.6 : 1}
      pressStyle={PRESS_STYLE.control}
    >
      {busy ? <Spinner size="small" color={primary} /> : null}
      {!busy && icon ? <MaterialIcons name={icon} size={16} color={primary} /> : null}
      <Text fontSize={14} fontWeight="600" color={selected ? '$onPrimary' : '$accent'}>
        {label}
      </Text>
    </XStack>
  );
}
