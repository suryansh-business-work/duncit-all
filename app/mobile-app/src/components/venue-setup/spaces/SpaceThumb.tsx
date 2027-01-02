import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { AppImage } from '@/components/AppImage';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  url: string;
  /** A table shows the table icon until it has a photo; every other space a door. */
  table: boolean;
  size: number;
  /** What the photo shows; left out where the text beside it says so. */
  label?: string;
}

/** A space's photo, or an icon of what it is. */
export function SpaceThumb({ url, table, size, label }: Readonly<Props>) {
  const { muted } = useThemeColors();
  return (
    <YStack
      width={size}
      height={size}
      borderRadius={radii.xs}
      overflow="hidden"
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
    >
      {url ? (
        <AppImage
          testID="space-photo"
          source={{ uri: url }}
          accessibilityLabel={label}
          style={{ width: size, height: size }}
        />
      ) : (
        <MaterialIcons
          name={table ? 'table-restaurant' : 'meeting-room'}
          size={size / 2}
          color={muted}
        />
      )}
    </YStack>
  );
}
