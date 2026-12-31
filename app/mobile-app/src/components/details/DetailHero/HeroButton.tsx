import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

export type HeroIconName = ComponentProps<typeof MaterialIcons>['name'];

/** The dark disc a control wears over a photo — a black scrim, legible on any
 * picture in either theme (mWeb twin: ClubHeroActions' heroScrim). */
const HERO_SCRIM = 'rgba(0,0,0,0.45)';

interface Props {
  icon: HeroIconName;
  /** The spoken name — the button shows only an icon. */
  label?: string;
  onPress: () => void;
  active?: boolean;
  loading?: boolean;
  /** A dark scrim disc (the club hero); off, a surface disc (the pod hero). */
  overMedia?: boolean;
  testID?: string;
}

/** A round button — the detail pages' control over the photo (back and the page
 * actions): a 48px surface disc, or a 40px dark scrim. An `active` toggle wears
 * the accent. */
export function HeroButton({
  icon,
  label,
  onPress,
  active,
  loading,
  overMedia = false,
  testID,
}: Readonly<Props>) {
  const { color, primary, onPrimary } = useThemeColors();
  const idleColor = overMedia ? onPrimary : color;
  const size = overMedia ? 40 : 48;
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-busy={loading}
      hitSlop={2}
      onPress={onPress}
      width={size}
      height={size}
      borderRadius={size / 2}
      alignItems="center"
      justifyContent="center"
      backgroundColor={overMedia ? HERO_SCRIM : '$surface'}
      pressStyle={PRESS_STYLE.row}
    >
      {loading ? (
        <Spinner color={idleColor} />
      ) : (
        <MaterialIcons
          name={icon}
          size={overMedia ? 20 : 24}
          color={active ? primary : idleColor}
        />
      )}
    </XStack>
  );
}
