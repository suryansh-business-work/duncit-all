import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { IconDisc } from '@/studio/components/IconDisc';

interface Props {
  icon: ComponentProps<typeof MaterialIcons>['name'];
  text: string;
  testID: string;
  onPress: () => void;
  /** A hairline above, on every row but a card's first. */
  divided?: boolean;
}

/** One line of the home that opens its screen: an icon, what it says and a chevron. */
export function HomeRow({ icon, text, testID, onPress, divided = false }: Readonly<Props>) {
  const { muted } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={text}
      tabIndex={0}
      onPress={onPress}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={16}
      minHeight={68}
      borderTopWidth={divided ? 1 : 0}
      borderColor="$borderColor"
    >
      <IconDisc name={icon} />
      <Text flex={1} fontSize={15} fontWeight="600" color="$color">
        {text}
      </Text>
      <MaterialIcons name="chevron-right" size={20} color={muted} />
    </XStack>
  );
}
