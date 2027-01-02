import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  onPress: () => void;
  testID?: string;
  disabled?: boolean;
  /** Looks disabled, and can still be pressed: pressing it says why it is off. */
  off?: boolean;
  busy?: boolean;
  /** Filled primary circle (send, stop) instead of a bare glyph. */
  filled?: boolean;
  /** A surface circle with an outline: the buttons of a title bar. */
  ringed?: boolean;
  active?: boolean;
  size?: number;
}

/** The round icon button Ask Duncit's header, composer and bubbles share. */
export function AskIconButton({
  icon,
  label,
  onPress,
  testID,
  disabled,
  off,
  busy,
  filled,
  ringed,
  active,
  size = 22,
}: Readonly<Props>) {
  const { color: ink, muted, onPrimary, primary } = useThemeColors();
  let tint = muted;
  let ground: '$primary' | '$surface' | 'transparent' = 'transparent';
  if (ringed) {
    tint = ink;
    ground = '$surface';
  }
  if (filled) {
    tint = onPrimary;
    ground = '$primary';
  } else if (active) tint = primary;
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={disabled || off}
      aria-busy={busy}
      aria-pressed={active}
      flexShrink={0}
      width={44}
      height={44}
      borderRadius={22}
      alignItems="center"
      justifyContent="center"
      backgroundColor={ground}
      borderWidth={ringed ? 1 : 0}
      borderColor="$borderColor"
      opacity={disabled || off ? 0.45 : 1}
      pressStyle={filled ? PRESS_STYLE.surface : PRESS_STYLE.inline}
      onPress={disabled || busy ? undefined : onPress}
    >
      {busy ? (
        <Spinner size="small" color={tint} />
      ) : (
        <MaterialIcons name={icon} size={size} color={tint} />
      )}
    </XStack>
  );
}
