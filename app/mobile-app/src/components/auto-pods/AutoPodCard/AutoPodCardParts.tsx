import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

/** One labelled detail line with its icon: the pinned city, the venue, the slot. */
export function DetailLine({
  icon,
  value,
  tint,
}: Readonly<{
  icon: 'location-city' | 'place' | 'event' | 'videocam';
  value: string;
  tint: string;
}>) {
  return (
    <XStack alignItems="flex-start" gap={6}>
      <MaterialIcons name={icon} size={18} color={tint} style={{ marginTop: 1 }} />
      <Text flex={1} fontSize={14} color="$color">
        {value}
      </Text>
    </XStack>
  );
}

/**
 * Physical or virtual, as a chip in the details sheet: a
 * virtual offer waits on two partners and a physical one on three. The MUI
 * twin draws the same tag.
 */
export function ModeTag({ virtual, label }: Readonly<{ virtual: boolean; label: string }>) {
  const { muted, onPrimary } = useThemeColors();
  return (
    <XStack
      testID="auto-pod-mode-tag"
      alignSelf="flex-start"
      alignItems="center"
      gap={4}
      paddingHorizontal={10}
      height={32}
      borderRadius={999}
      backgroundColor={virtual ? '$primary' : '$soft'}
    >
      <MaterialIcons
        name={virtual ? 'videocam' : 'place'}
        size={16}
        color={virtual ? onPrimary : muted}
      />
      <Text fontSize={13} fontWeight="600" color={virtual ? '$onPrimary' : '$color'}>
        {label}
      </Text>
    </XStack>
  );
}
