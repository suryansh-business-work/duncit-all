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
  /** The card's main action: filled, and as wide as its row. */
  cta?: boolean;
  /** A quiet text action: no outline (mWeb's text button). */
  plain?: boolean;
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
  cta = false,
  plain = false,
}: Readonly<Props>) {
  const { primary, onPrimary } = useThemeColors();
  const filled = selected || cta;
  const ink = filled ? onPrimary : primary;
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
      justifyContent="center"
      flexGrow={cta ? 1 : 0}
      gap={spacing.sm}
      paddingHorizontal={16}
      height={44}
      borderRadius={999}
      borderWidth={plain ? 0 : 1}
      borderColor="$primary"
      backgroundColor={filled ? '$primary' : 'transparent'}
      opacity={inert ? 0.6 : 1}
      pressStyle={PRESS_STYLE.control}
    >
      {busy ? <Spinner size="small" color={ink} /> : null}
      {!busy && icon ? <MaterialIcons name={icon} size={16} color={ink} /> : null}
      <Text fontSize={14} fontWeight="600" color={filled ? '$onPrimary' : '$accent'}>
        {label}
      </Text>
    </XStack>
  );
}
