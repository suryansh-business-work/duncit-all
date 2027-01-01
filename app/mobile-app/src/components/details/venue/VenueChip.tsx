import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

type Props = Readonly<{
  label: string;
  icon?: ComponentProps<typeof MaterialIcons>['name'];
  testID?: string;
}>;

/** A soft info pill — venue type, rating, tags, amenities. */
export function VenueChip({ label, icon, testID }: Props) {
  const { accent } = useThemeColors();
  return (
    <XStack
      testID={testID}
      alignItems="center"
      gap={6}
      borderRadius={999}
      paddingHorizontal={12}
      paddingVertical={6}
      backgroundColor="$soft"
    >
      {icon ? <MaterialIcons name={icon} size={16} color={accent} aria-hidden /> : null}
      <Text fontSize={13} fontWeight="600" color="$color">
        {label}
      </Text>
    </XStack>
  );
}
