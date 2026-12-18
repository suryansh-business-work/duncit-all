import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  icon: ComponentProps<typeof MaterialIcons>['name'];
  text: string;
  testID: string;
  onPress: () => void;
}

/** One line of the home that opens its screen: an icon, what it says and a chevron. */
export function HomeRow({ icon, text, testID, onPress }: Readonly<Props>) {
  const { accent, muted } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={text}
      tabIndex={0}
      onPress={onPress}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={12}
      minHeight={48}
    >
      <MaterialIcons name={icon} size={22} color={accent} />
      <Text flex={1} fontSize={15} fontWeight="600" color="$color">
        {text}
      </Text>
      <MaterialIcons name="chevron-right" size={20} color={muted} />
    </XStack>
  );
}
