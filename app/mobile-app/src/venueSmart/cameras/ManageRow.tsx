import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  title: string;
  subtitle: string;
  onPress: () => void;
}

/** One way of changing a camera, as a row of its card: what, as it stands, and a chevron. */
export function ManageRow({ testID, icon, title, subtitle, onPress }: Readonly<Props>) {
  const { accent, muted } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={`${title}. ${subtitle}`}
      tabIndex={0}
      onPress={onPress}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={12}
      minHeight={56}
      padding={16}
    >
      <MaterialIcons name={icon} size={22} color={accent} />
      <YStack flex={1} gap={2}>
        <Text fontSize={15} fontWeight="600" color="$color">
          {title}
        </Text>
        <Text fontSize={13} color="$muted">
          {subtitle}
        </Text>
      </YStack>
      <MaterialIcons name="chevron-right" size={22} color={muted} />
    </XStack>
  );
}
