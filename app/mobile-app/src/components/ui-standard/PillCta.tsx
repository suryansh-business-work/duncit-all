import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

import { UI_RADIUS, UI_SIZE } from './tokens';

interface Props {
  label: string;
  onPress: () => void;
  /** `primary`: the accent fill. `ink`: the text colour as the fill, for a quieter second action. */
  variant?: 'primary' | 'ink';
  testID?: string;
}

/**
 * The standard's call-to-action inside a card: a 40px pill, the label and a
 * trailing arrow. Sits at its own width (never stretched). mWeb twin: the
 * Home cards' `btn-sm` buttons.
 */
export function PillCta({ label, onPress, variant = 'primary', testID }: Readonly<Props>) {
  const { onPrimary, background } = useThemeColors();
  const ink = variant === 'primary' ? onPrimary : background;
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={label}
      tabIndex={0}
      onPress={onPress}
      alignSelf="flex-start"
      alignItems="center"
      gap={8}
      height={UI_SIZE.cta}
      paddingHorizontal={16}
      borderRadius={UI_RADIUS.pill}
      backgroundColor={variant === 'primary' ? '$primary' : '$color'}
      pressStyle={PRESS_STYLE.control}
    >
      <Text
        fontSize={14}
        fontWeight="700"
        color={variant === 'primary' ? '$onPrimary' : '$background'}
      >
        {label}
      </Text>
      <MaterialIcons name="arrow-forward" size={18} color={ink} />
    </XStack>
  );
}
